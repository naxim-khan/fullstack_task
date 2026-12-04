import { toast } from "sonner";

/**
 * The app's toast API. Components call `notify.*`, never `sonner` directly, so the toast library
 * can change in one place. Toasts are for transient confirmations. Errors that block a form stay
 * inline (<Alert>), next to the form. Pass an `id` to de-duplicate repeated calls.
 */
export const notify = {
  success: (message: string, options?: { id?: string }) => toast.success(message, options),
  info: (message: string, options?: { id?: string }) => toast.info(message, options),
  error: (message: string, options?: { id?: string }) => toast.error(message, options),
};
