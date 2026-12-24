export function isTemporarilyIgnoredSource(item) {
  const domains = [item?.sourceDomain, item?.url, item?.link];
  return domains.some(value => {
    try { return new URL(String(value).includes('://') ? value : `https://${value}`).hostname.toLowerCase().endsWith('.ua'); }
    catch { return false; }
  });
}
