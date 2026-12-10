/** Fixed locale and time zone, so the server and the browser always render the same text. */
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const moneyFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const formatDate = (iso) => dateFormat.format(new Date(iso));
export const formatMoney = (cents) => moneyFormat.format(cents / 100);
