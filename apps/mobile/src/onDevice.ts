// Web: no on-device models; agents run on the laptop (or rules).
import { phoneCachedRegistered } from './agents';

export async function initPhoneAgents() {
  phoneCachedRegistered();
}
export async function phoneStylistOn() { return false; }
export async function setPhoneStylist(_on: boolean) {}
