// Web: no on-device models; agents run on the laptop (or rules).
import { phoneCachedRegistered } from './agents';

export async function initPhoneAgents() {
  phoneCachedRegistered();
}
