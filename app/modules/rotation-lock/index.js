// Holds the picture the way it is now while tilting steers. iOS only: elsewhere
// there is no such module, and this quietly does nothing.
import { requireOptionalNativeModule } from 'expo';

const native = requireOptionalNativeModule('RotationLock');
export const lockRotation = (on) => native?.setLocked(on);
