import { basename } from 'node:path';
import type KoffiModule from 'koffi';
import { logger } from '../services/logger.js';

export interface NativeForegroundWindow {
  readonly handle: string;
  readonly title: string;
  readonly processId: number;
}

export interface Win32BridgeLike {
  isSupported: () => boolean;
  getForegroundWindow: () => NativeForegroundWindow | null;
  getProcessBasename?: (processId: number) => string | null;
  isWindowValid: (handle: string) => boolean;
  focusWindow: (handle: string) => boolean;
  sendCtrlV: () => boolean;
}

interface KoffiUser32Bindings {
  GetForegroundWindow: () => unknown;
  IsWindow: (hwnd: unknown) => number;
  SetForegroundWindow: (hwnd: unknown) => number;
  GetWindowTextW: (hwnd: unknown, buf: Buffer, maxCount: number) => number;
  GetWindowThreadProcessId: (hwnd: unknown, pidOut: Uint32Array) => number;
  SendInput: (cInputs: number, pInputs: Buffer, cbSize: number) => number;
  getProcessImageName: (processId: number) => string | null;
  hwndToString: (hwnd: unknown) => string;
  stringToHwnd: (handle: string) => unknown;
}

const INPUT_KEYBOARD = 1;
const KEYEVENTF_KEYUP = 0x0002;
const VK_CONTROL = 0x11;
const VK_V = 0x56;
// sizeof(INPUT) on Windows x64 is 40 bytes (4 type + 4 pad + 32 union)
const INPUT_SIZE_X64 = 40;

function writeKeyInput(buf: Buffer, offset: number, vk: number, keyUp: boolean): void {
  buf.writeUInt32LE(INPUT_KEYBOARD, offset); // type
  buf.writeUInt16LE(vk, offset + 8); // ki.wVk
  buf.writeUInt16LE(0, offset + 10); // ki.wScan
  buf.writeUInt32LE(keyUp ? KEYEVENTF_KEYUP : 0, offset + 12); // ki.dwFlags
  buf.writeUInt32LE(0, offset + 16); // ki.time
}

/**
 * In-process Win32 bridge using `koffi` against `user32.dll`.
 * Uses zero PowerShell, CMD, shell scripts, or external executables.
 * Strictly limited to foreground inspection, focus restore, and Ctrl+V paste.
 */
export class Win32Bridge implements Win32BridgeLike {
  private bindings: KoffiUser32Bindings | null = null;
  private loadAttempted = false;

  isSupported(): boolean {
    if (process.platform !== 'win32' || process.arch !== 'x64') {
      return false;
    }
    return this.ensureBindings() !== null;
  }

  getForegroundWindow(): NativeForegroundWindow | null {
    const api = this.ensureBindings();
    if (!api) {
      return null;
    }

    const hwnd = api.GetForegroundWindow();
    if (!hwnd) {
      return null;
    }

    const handle = api.hwndToString(hwnd);
    if (!handle || handle === '0') {
      return null;
    }

    const titleBuf = Buffer.alloc(512 * 2);
    const len = api.GetWindowTextW(hwnd, titleBuf, 512);
    const title = len > 0 ? titleBuf.toString('utf16le', 0, len * 2).trim() : '';

    const pidOut = new Uint32Array(1);
    api.GetWindowThreadProcessId(hwnd, pidOut);
    const processId = pidOut[0] ?? 0;

    return { handle, title, processId };
  }

  getProcessBasename(processId: number): string | null {
    if (!Number.isInteger(processId) || processId <= 0) {
      return null;
    }
    const api = this.ensureBindings();
    if (!api) {
      return null;
    }
    try {
      const fullPath = api.getProcessImageName(processId);
      if (!fullPath) {
        return null;
      }
      const name = basename(fullPath).trim().toLowerCase();
      return name.length > 0 ? name : null;
    } catch {
      return null;
    }
  }

  isWindowValid(handle: string): boolean {
    const api = this.ensureBindings();
    if (!api) {
      return false;
    }

    try {
      const hwnd = api.stringToHwnd(handle);
      return api.IsWindow(hwnd) !== 0;
    } catch {
      return false;
    }
  }

  focusWindow(handle: string): boolean {
    const api = this.ensureBindings();
    if (!api) {
      return false;
    }

    try {
      const hwnd = api.stringToHwnd(handle);
      if (api.IsWindow(hwnd) === 0) {
        return false;
      }
      return api.SetForegroundWindow(hwnd) !== 0;
    } catch (error) {
      logger.warn({ err: error }, 'SetForegroundWindow failed');
      return false;
    }
  }

  sendCtrlV(): boolean {
    const api = this.ensureBindings();
    if (!api) {
      return false;
    }

    try {
      const inputs = Buffer.alloc(INPUT_SIZE_X64 * 4);
      writeKeyInput(inputs, INPUT_SIZE_X64 * 0, VK_CONTROL, false);
      writeKeyInput(inputs, INPUT_SIZE_X64 * 1, VK_V, false);
      writeKeyInput(inputs, INPUT_SIZE_X64 * 2, VK_V, true);
      writeKeyInput(inputs, INPUT_SIZE_X64 * 3, VK_CONTROL, true);

      const sent = api.SendInput(4, inputs, INPUT_SIZE_X64);
      return sent === 4;
    } catch (error) {
      logger.warn({ err: error }, 'SendInput Ctrl+V failed');
      return false;
    }
  }

  private ensureBindings(): KoffiUser32Bindings | null {
    if (this.loadAttempted) {
      return this.bindings;
    }
    this.loadAttempted = true;

    try {
      // Dynamic require so tests and non-Windows platforms never crash at import time
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const koffi = require('koffi') as typeof KoffiModule;
      const user32 = koffi.load('user32.dll');

      const GetForegroundWindow = user32.func('uintptr_t __stdcall GetForegroundWindow()');
      const IsWindow = user32.func('int __stdcall IsWindow(uintptr_t hwnd)');
      const SetForegroundWindow = user32.func(
        'int __stdcall SetForegroundWindow(uintptr_t hwnd)',
      );
      const GetWindowTextW = user32.func(
        'int __stdcall GetWindowTextW(uintptr_t hwnd, void* lpString, int nMaxCount)',
      );
      const GetWindowThreadProcessId = user32.func(
        'uint32 __stdcall GetWindowThreadProcessId(uintptr_t hwnd, _Out_ uint32* lpdwProcessId)',
      );
      const SendInput = user32.func(
        'uint32 __stdcall SendInput(uint32 cInputs, void* pInputs, int cbSize)',
      );
      const kernel32 = koffi.load('kernel32.dll');
      const OpenProcess = kernel32.func(
        'uintptr_t __stdcall OpenProcess(uint32 dwDesiredAccess, int bInheritHandle, uint32 dwProcessId)',
      );
      const QueryFullProcessImageNameW = kernel32.func(
        'int __stdcall QueryFullProcessImageNameW(uintptr_t hProcess, uint32 dwFlags, void* lpExeName, _Inout_ uint32* lpdwSize)',
      );
      const CloseHandle = kernel32.func('int __stdcall CloseHandle(uintptr_t hObject)');
      const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

      this.bindings = {
        GetForegroundWindow: () => GetForegroundWindow(),
        IsWindow: (hwnd) => Number(IsWindow(hwnd)),
        SetForegroundWindow: (hwnd) => Number(SetForegroundWindow(hwnd)),
        GetWindowTextW: (hwnd, buf, maxCount) => Number(GetWindowTextW(hwnd, buf, maxCount)),
        GetWindowThreadProcessId: (hwnd, pidOut) =>
          Number(GetWindowThreadProcessId(hwnd, pidOut)),
        SendInput: (cInputs, pInputs, cbSize) =>
          Number(SendInput(cInputs, pInputs, cbSize)),
        getProcessImageName: (pid) => {
          const handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
          if (!handle) {
            return null;
          }
          try {
            const sizeBuf = new Uint32Array([512]);
            const pathBuf = Buffer.alloc(512 * 2);
            const ok = Number(QueryFullProcessImageNameW(handle, 0, pathBuf, sizeBuf));
            if (ok === 0) {
              return null;
            }
            const chars = sizeBuf[0] ?? 0;
            return chars > 0 ? pathBuf.toString('utf16le', 0, chars * 2) : null;
          } finally {
            CloseHandle(handle);
          }
        },
        hwndToString: (hwnd) => String(hwnd),
        stringToHwnd: (handle) => BigInt(handle),
      };

      logger.info('Win32 user32.dll bridge initialized via koffi');
      return this.bindings;
    } catch (error) {
      logger.error({ err: error }, 'Failed to load Win32 user32.dll bindings via koffi');
      this.bindings = null;
      return null;
    }
  }
}
