import { useContext } from 'react';
import { ToastContext } from '../context/ToastContext.jsx';

// const toast = useToast();  toast('Saved.')
export function useToast() {
  return useContext(ToastContext);
}
