import { useEffect, useRef, useState } from 'react';
import Button from '../../components/ui/Button.jsx';
import Chip from '../../components/ui/Chip.jsx';
import Icon from '../../components/ui/Icons.jsx';
import { landing } from '../../content/landing.js';
import { site } from '../../config/site';
import { useOS } from '../../hooks/useOS';

const { downloadMenu, cta } = landing;

export default function DownloadMenu() {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);
  const os = useOS();

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // The visitor's own system comes first.
  const systems = [...downloadMenu.systems].sort((a, b) => (b.key === os) - (a.key === os));

  return (
    <div ref={wrapRef} className="relative">
      <Button
        ref={buttonRef}
        variant="outline"
        size="lg"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="download-menu"
        onClick={() => setOpen((value) => !value)}
      >
        <Icon name="download" className="h-[18px] w-[18px]" />
        {cta.download}
      </Button>

      {open && (
        <ul
          id="download-menu"
          className="absolute left-0 top-[calc(100%+8px)] z-10 m-0 w-60 list-none rounded-lg border border-line bg-surface p-1.5 shadow-pop"
        >
          {systems.map((system) => {
            const link = site.downloads[system.key];
            const mine = system.key === os;
            const row = 'flex items-center justify-between gap-4 rounded-md px-3 py-2.5 font-medium no-underline';
            return (
              <li key={system.key}>
                {link ? (
                  <a href={link} target="_blank" rel="noreferrer" className={`${row} hover:bg-alt`}>
                    {system.label}
                    {mine && <Chip tone="success">{downloadMenu.yourSystem}</Chip>}
                  </a>
                ) : (
                  <span className={`${row} text-muted`} aria-disabled="true">
                    {system.label}
                    <Chip tone="neutral">{downloadMenu.comingSoon}</Chip>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
