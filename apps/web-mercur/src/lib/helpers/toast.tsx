import { toast as notifications } from '@/lib/notifications';

// Compatibility for older Mercur components: keep descriptions and dismiss
// affordance, but use the same duration, colors, queue and modal lane as CoVie.
export const toast = {
  info: ({ title, description }: { description?: string; title: string }) =>
    notifications.info(title,{description}),
  success: ({ title, description }: { description?: string; title: string }) =>
    notifications.success(title,{description,closeButton:true}),
  error: ({ title, description }: { description?: string; title: string }) =>
    notifications.error(title,{description,closeButton:true}),
};
