import { useLayoutEffect, useRef, type ReactNode } from "react";

// The top layer keeps dashboard controls and global shortcuts out of the tab order.
export function ReplayDialog({ className, label, onClose, children, dismissOutside = true }: {
  className: string; label: string; onClose: () => void; children: ReactNode; dismissOutside?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => { dialog.close(); document.body.style.overflow = overflow; };
  }, []);
  return <dialog ref={ref} className={className} aria-label={label}
    onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }}
    onClick={(e) => { if (dismissOutside && e.target === e.currentTarget && (className === "mr-sheet" || className === "ms-dialog")) onClose(); }}>
    {children}
  </dialog>;
}
