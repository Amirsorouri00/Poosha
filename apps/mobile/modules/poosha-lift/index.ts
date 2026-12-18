import { requireOptionalNativeModule } from 'expo';

/** Apple's on-device subject lift (iOS 17+, development build). null where the native module is missing (web, Android, Expo Go). */
type Lift = { lift(uri: string): Promise<{ uri: string; instances: number; kept: number; width: number; height: number } | null> };
export const PooshaLift = requireOptionalNativeModule<Lift>('PooshaLift');
