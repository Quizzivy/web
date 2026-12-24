/** telHref is the `tel:` address of a phone number as the centre writes it. */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^0-9+]/g, "")}`;
}
