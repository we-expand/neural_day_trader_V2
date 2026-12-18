import { useEffect, useState } from 'react';

// Celular em pé (largura) ou deitado (pouca altura + tela de toque).
const PHONE_QUERY = '(max-width: 767px), (max-height: 500px) and (pointer: coarse)';

export function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches);
  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY);
    const update = () => setIsPhone(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return isPhone;
}
