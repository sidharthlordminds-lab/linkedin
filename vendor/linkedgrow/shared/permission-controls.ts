/** Read-only screens keep navigation, inspection and list filters usable. */
export function isViewControl(name: string, role: string | null = null) {
  if (["tab"].includes(role || "")) return true;
  const text = name.trim().toLowerCase();
  if (/^\d+(d|w|m|y)$/.test(text)) return true;
  if (
    /sync|generate|publish|save|delete|remove|approve|reject|send|upload|schedule|connect|create|duplicate|enable|disable|start|pause|resume/.test(
      text,
    )
  )
    return false;
  return /^(search|filter|sort|apply filters|clear filters|reset filters|refresh workspace|refresh list|refresh$|view|details|preview|open|close|cancel|back|next|previous|prev|more|show|hide|expand|collapse|zoom|fit|download|export|week|month|year|today|all\b|newest|oldest|drafts$|scheduled$|published$|pending$|completed$|history$|copy)/.test(
    text,
  );
}
