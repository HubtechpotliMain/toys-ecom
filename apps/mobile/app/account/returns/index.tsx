import { Redirect } from 'expo-router';

/** Returns are managed from the order detail screen; keep the web path resolvable. */
export default function ReturnsIndex() {
  return <Redirect href="/account/orders" />;
}
