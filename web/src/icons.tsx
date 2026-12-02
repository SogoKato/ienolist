// Line icons. They are decoration: the button or link around each one says what it does.
const icon = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

export const PencilIcon = () => (
  <svg {...icon}>
    <path d="M4 20l1-4L15.5 5.5a2.12 2.12 0 0 1 3 3L8 19z" />
    <path d="M13.5 7.5l3 3" />
  </svg>
);

export const TrashIcon = () => (
  <svg {...icon}>
    <path d="M4 7h16" />
    <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

// Eight teeth around a hole.
export const GearIcon = () => (
  <svg {...icon}>
    <path d="M19.41 10.29L21.88 10.44A10 10 0 0 1 21.88 13.56L19.41 13.71A7.6 7.6 0 0 1 18.45 16.03L20.09 17.88A10 10 0 0 1 17.88 20.09L16.03 18.45A7.6 7.6 0 0 1 13.71 19.41L13.56 21.88A10 10 0 0 1 10.44 21.88L10.29 19.41A7.6 7.6 0 0 1 7.97 18.45L6.12 20.09A10 10 0 0 1 3.91 17.88L5.55 16.03A7.6 7.6 0 0 1 4.59 13.71L2.12 13.56A10 10 0 0 1 2.12 10.44L4.59 10.29A7.6 7.6 0 0 1 5.55 7.97L3.91 6.12A10 10 0 0 1 6.12 3.91L7.97 5.55A7.6 7.6 0 0 1 10.29 4.59L10.44 2.12A10 10 0 0 1 13.56 2.12L13.71 4.59A7.6 7.6 0 0 1 16.03 5.55L17.88 3.91A10 10 0 0 1 20.09 6.12L18.45 7.97A7.6 7.6 0 0 1 19.41 10.29Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

// A question mark in a circle: the way to the help, next to the gear.
export const HelpIcon = () => (
  <svg {...icon}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.4" />
    <path d="M12 17h.01" />
  </svg>
);

// A speech bubble: something to ask an assistant.
export const ChatIcon = () => (
  <svg {...icon}>
    <path d="M4 5h16v11H9l-5 4z" />
  </svg>
);

// A picture: a frame with a hill and the sun.
export const PhotoIcon = () => (
  <svg {...icon}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="8.5" cy="10" r="1.5" />
    <path d="M21 16l-5-5-8 8" />
  </svg>
);

// A key: what a passkey is, for people who have not met one.
export const KeyIcon = () => (
  <svg {...icon}>
    <circle cx="8" cy="12" r="4" />
    <path d="M12 12h9M18 12v3M21 12v2.5" />
  </svg>
);

// Opens a menu below.
export const ChevronDownIcon = () => (
  <svg {...icon} width={18} height={18}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);

export const CloseIcon = () => (
  <svg {...icon}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

// A step that is done.
export const CheckIcon = () => (
  <svg {...icon} strokeWidth={2.5}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

// Safari's share button, drawn small inside a sentence that says to press it.
export const ShareIcon = () => (
  <svg {...icon} width={16} height={16}>
    <path d="M8 9H5.5v11h13V9H16" />
    <path d="M12 3v11" />
    <path d="M8.5 6.5L12 3l3.5 3.5" />
  </svg>
);

// Safari's page menu button, at the left end of the address field in the compact layout.
export const PageMenuIcon = () => (
  <svg {...icon} width={16} height={16}>
    <path d="M5 6h6M5 11h14M5 16h10" />
  </svg>
);

// What each empty list is for: a cart, a fridge, an open book.
export const CartIcon = () => (
  <svg {...icon}>
    <path d="M3 4h3l2.4 11h10.2l2-8H7" />
    <circle cx="10" cy="19" r="1.5" />
    <circle cx="17" cy="19" r="1.5" />
  </svg>
);

export const FridgeIcon = () => (
  <svg {...icon}>
    <rect x="6" y="2.5" width="12" height="19" rx="2.5" />
    <path d="M6 9.5h12M9 5.5v2M9 12v3" />
  </svg>
);

export const BookIcon = () => (
  <svg {...icon}>
    <path d="M4 5.5c2.5-1.5 5.5-1.5 8 0v14c-2.5-1.5-5.5-1.5-8 0z" />
    <path d="M12 5.5c2.5-1.5 5.5-1.5 8 0v14c-2.5-1.5-5.5-1.5-8 0" />
  </svg>
);

// Two links of a chain.
export const LinkIcon = () => (
  <svg {...icon}>
    <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
    <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
  </svg>
);
