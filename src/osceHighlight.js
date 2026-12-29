export function splitOsceMentions(value) {
  return String(value ?? '').split(/(\bOSCE\b)/gi);
}
