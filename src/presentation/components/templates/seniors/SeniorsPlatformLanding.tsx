import { SeniorsDiscover } from "./SeniorsDiscover";
import { SeniorsFrontHero } from "./SeniorsFrontHero";

/**
 * Platform /seniors — finalised 17B V3 one page: approved email-only
 * login at the top, static Discover Seniors content below on scroll.
 * Sky White (light) / Mono Dark (dark) following the device setting.
 */
export function SeniorsPlatformLanding() {
  return (
    <>
      <SeniorsFrontHero />
      <SeniorsDiscover />
    </>
  );
}
