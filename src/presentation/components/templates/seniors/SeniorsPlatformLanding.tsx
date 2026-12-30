"use client";

import { SeniorsFramerLanding } from "./SeniorsFramerLanding";
import { SeniorsFrontHero } from "./SeniorsFrontHero";

/**
 * Platform /seniors — chosen Sky White / Mono Dark Card first viewport
 * (basic information, then directly login; follows device setting),
 * with the existing Framer marketing content preserved below.
 */
export function SeniorsPlatformLanding() {
  return (
    <>
      <SeniorsFrontHero />
      <div id="seniors-more">
        <SeniorsFramerLanding />
      </div>
    </>
  );
}
