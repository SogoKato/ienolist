type Device = { standalone?: boolean; maxTouchPoints: number };

// A link to a site the person has to be signed in to (ChatGPT, Claude), opened where they are.
// On an iPhone or iPad, a web app added to the home screen opens other sites in a browser laid
// over it, with sign-ins of its own: the person would sign in again, and could not look back at
// the steps without closing it. There the link goes to Safari itself, through its x-safari-
// address (which Apple does not document, so a note beside the link says what to open by hand).
// Elsewhere, Android included, such links already open in the browser the person uses, and stay
// as they are. `standalone` is Safari's own; a Mac's web app has it too, but no touch, and opens
// other sites in the browser anyway.
export function signedInLink(url: string, device: Device) {
  if (device.standalone === true && device.maxTouchPoints > 0) return { href: `x-safari-${url}` };
  return { href: url, target: "_blank", rel: "noopener noreferrer" };
}
