/**
 * PIN validation utilities for student sign-in security
 */

const TRIVIAL_PINS = new Set([
  '0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999',
  '1234', '4321', '123456', '654321',
  '0123', '3210',
]);

export function isTrivialPin(pin: string): boolean {
  const cleaned = pin.trim();
  if (cleaned.length < 4 || cleaned.length > 6) return false;
  if (!/^\d+$/.test(cleaned)) return false;
  
  if (TRIVIAL_PINS.has(cleaned)) return true;
  
  const isSequential = cleaned.split('').every((digit, idx, arr) => {
    if (idx === 0) return true;
    const prev = parseInt(arr[idx - 1], 10);
    const curr = parseInt(digit, 10);
    return curr === prev + 1 || curr === prev - 1;
  });
  
  return isSequential;
}

export function validatePin(pin: string): { valid: boolean; message?: string } {
  const cleaned = pin.trim();
  
  if (cleaned.length === 0) {
    return { valid: false, message: 'Please enter a PIN' };
  }
  
  if (!/^\d+$/.test(cleaned)) {
    return { valid: false, message: 'PIN must contain only digits' };
  }
  
  if (cleaned.length < 4 || cleaned.length > 6) {
    return { valid: false, message: 'PIN must be 4 to 6 digits' };
  }
  
  if (isTrivialPin(cleaned)) {
    return { valid: false, message: 'This PIN is too simple. Choose a different one.' };
  }
  
  return { valid: true };
}
