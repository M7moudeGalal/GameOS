export interface NormalizedGamepadState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  cross: boolean;    // Confirm / Activate (PS4 ✕ / Xbox A)
  circle: boolean;   // Back / Cancel (PS4 ○ / Xbox B)
  square: boolean;   // Favorite / Secondary (PS4 □ / Xbox X)
  triangle: boolean; // Quick Play (PS4 △ / Xbox Y)
  l1: boolean;       // Previous main tab
  r1: boolean;       // Next main tab
  options: boolean;  // Toggle Fullscreen Game Mode
  psOrShare: boolean;// Toggle Floating Quick Hub
  rightStickY: number; // Smooth page scrolling (-1..1)
}

const STICK_DEADZONE = 0.45;
const SCROLL_DEADZONE = 0.22;

function isPressed(btn: GamepadButton | undefined): boolean {
  return Boolean(btn && (btn.pressed || btn.value > 0.5));
}

function isDualShockRawHid(gp: Pick<Gamepad, 'id' | 'mapping' | 'axes'>): boolean {
  if (gp.mapping === 'standard') return false;
  const id = (gp.id || '').toLowerCase();
  return (
    id.includes('054c') ||
    id.includes('wireless controller') ||
    id.includes('dualshock') ||
    id.includes('dualsense') ||
    id.includes('sony')
  );
}

/**
 * Decodes the Windows HID HAT switch value on Axis 9 for raw DualShock 4 USB connections
 * (where mapping === "" instead of "standard").
 */
function decodeDualShockHat(hatValue: number | undefined): {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
} {
  if (hatValue === undefined || Number.isNaN(hatValue) || hatValue > 1.05 || hatValue < -1.05) {
    return { up: false, down: false, left: false, right: false };
  }
  // 8-way HAT values mapped evenly across [-1.0, +1.0]:
  // Up=-1.0, UpRight=-0.71, Right=-0.43, DownRight=-0.14, Down=0.14, DownLeft=0.43, Left=0.71, UpLeft=1.0
  const near = (target: number) => Math.abs(hatValue - target) < 0.16;
  return {
    up: near(-1.0) || near(-0.714) || near(1.0),
    right: near(-0.714) || near(-0.429) || near(-0.143),
    down: near(-0.143) || near(0.143) || near(0.429),
    left: near(0.429) || near(0.714) || near(1.0),
  };
}

/**
 * Normalizes PS4 DualShock 4 (both Bluetooth standard mapping AND raw Windows USB HID),
 * DualSense, DS4Windows, and Xbox controllers into one unified input state.
 */
export function readNormalizedGamepad(
  gp: Pick<Gamepad, 'id' | 'mapping' | 'buttons' | 'axes'>
): NormalizedGamepadState {
  const b = gp.buttons || [];
  const a = gp.axes || [];
  const rawDs4 = isDualShockRawHid(gp);

  const lx = a[0] ?? 0;
  const ly = a[1] ?? 0;
  const rawRy = rawDs4 ? (a[5] ?? a[3] ?? 0) : (a[3] ?? 0);
  const rightStickY = Math.abs(rawRy) > SCROLL_DEADZONE ? rawRy : 0;

  let dpadUp = false;
  let dpadDown = false;
  let dpadLeft = false;
  let dpadRight = false;

  if (rawDs4) {
    const hat = decodeDualShockHat(a[9]);
    dpadUp = hat.up;
    dpadDown = hat.down;
    dpadLeft = hat.left;
    dpadRight = hat.right;
  } else {
    dpadUp = isPressed(b[12]);
    dpadDown = isPressed(b[13]);
    dpadLeft = isPressed(b[14]);
    dpadRight = isPressed(b[15]);
  }

  return {
    up: dpadUp || ly < -STICK_DEADZONE,
    down: dpadDown || ly > STICK_DEADZONE,
    left: dpadLeft || lx < -STICK_DEADZONE,
    right: dpadRight || lx > STICK_DEADZONE,
    // Raw DS4 USB: Square=0, Cross=1, Circle=2, Triangle=3, PS=12
    // Standard mapping: Cross=0, Circle=1, Square=2, Triangle=3, PS=16
    cross: rawDs4 ? isPressed(b[1]) : isPressed(b[0]),
    circle: rawDs4 ? isPressed(b[2]) : isPressed(b[1]),
    square: rawDs4 ? isPressed(b[0]) : isPressed(b[2]),
    triangle: isPressed(b[3]),
    l1: isPressed(b[4]),
    r1: isPressed(b[5]),
    options: isPressed(b[9]),
    psOrShare: isPressed(b[8]) || isPressed(rawDs4 ? b[12] : b[16]),
    rightStickY,
  };
}
