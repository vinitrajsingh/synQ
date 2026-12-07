import { serif } from "@/lib/fonts";
import { cx } from "./ui";

/* Photo panel of the login and sign-up pages: friends watching a sunrise together, the idea behind synQ
   (finding the ground you share). Photo under the Pixabay Content License, served as WebP. */

export function AuthShowcase() {
  return (
    <div className="relative isolate h-full overflow-hidden bg-[#1a1410]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/auth/sunrise-friends.webp"
        srcSet="/auth/sunrise-friends-900.webp 900w, /auth/sunrise-friends.webp 1280w"
        sizes="(min-width: 1024px) 46vw, 0px"
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 -z-10 h-full w-full object-cover object-[center_58%]"
      />
      {/* darken the bright sky so the headline reads, and fade the inner edge into the page */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(9_9_11/0.85)_0%,rgb(9_9_11/0.6)_18%,rgb(9_9_11/0.25)_32%,rgb(9_9_11/0)_46%)]" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--color-bg)_0%,rgb(9_9_11/0.55)_7%,rgb(9_9_11/0)_20%)]" />

      <div className="px-14 pt-[14vh] [text-shadow:0_2px_24px_rgb(0_0_0/0.45)] xl:px-20">
        <p className="text-[26px] font-semibold leading-tight tracking-[-0.035em] text-white xl:text-[34px]">
          Write to founders you
        </p>
        <p className={cx(serif.className, "text-[40px] italic leading-[0.95] text-[#ffb27a] xl:text-[56px]")}>
          share ground with.
        </p>
      </div>
    </div>
  );
}
