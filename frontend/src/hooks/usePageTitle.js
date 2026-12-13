import { useEffect } from 'react';
import { site } from '../config/site';

// Sets the browser tab title: "Terms of Service · BrainBlitz"
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${site.brand.name}` : site.brand.name;
  }, [title]);
}
