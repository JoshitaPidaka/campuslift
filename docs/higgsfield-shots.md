# Higgsfield shot list for the CampusLift landing page

The reels you shared get their realism from generated photo-real media that the page scrubs or swaps.
These shots do the same job for CampusLift. Generate them in Higgsfield; I pick them up from your
account, cut them into frames and wire them in.

## How to generate (applies to every shot)

1. **Make the still first.** Use GPT Image 2.6 at quality "high" and resolution 2k, or Cinema Studio Image 2.5 at 2k.
   Generate a few, keep the best, and reuse it as the start frame so the video stays consistent.
2. **Then animate it.** Use Cinema Studio Video 3.0 at 1080p, or Seedance 2.5 at 1080p, in image-to-video mode with
   the still as `start_image`.
   - Turn audio off.
   - Keep the camera move slow and continuous, with no cuts. A scroll scrub needs one unbroken move.
3. **Aspect and length:** 16:9 for desktop and 9:16 for phones (make both if you can). Each clip 6–8 seconds.
4. **Leave out:** text, logos, brand names on the bikes, and real people's faces you don't have rights to.

---

## Shot 1: hero opener (scrubbed over the first two screens)

Still prompt:
> Photorealistic early-morning scene outside a modern Indian university gate in Amaravati, Andhra Pradesh. Wide
> clean road, red-earth verge, young neem trees, soft golden sunrise haze. A white roadside milestone with a
> yellow domed top stands in the foreground. Shot on a 35mm cinema lens, shallow depth of field, natural colour,
> no text, no logos.

Video prompt (start image = the still):
> Slow, steady dolly forward along the road toward the gate. A student rider on an unbranded retro roadster
> motorcycle enters from behind the camera and pulls up beside the milestone. He lifts a spare helmet from the
> pillion and holds it out. Realistic motion, gentle camera, no cuts, morning light.

## Shot 2: the driver choosing a road (between the opener and the live map)

Still prompt:
> Photorealistic close-up of a student's hand holding a phone above a motorcycle fuel tank, early morning,
> the phone screen glowing with a simple map that has three coloured route lines (yellow, blue, green).
> Shallow depth of field, real skin texture, soft sunrise rim light, no readable text, no logos.

Video prompt:
> The thumb taps the yellow line. The camera slowly pushes in past the phone and out over the handlebars onto the
> real road ahead. Smooth single move, no cuts.

## Shot 3: exploded bike and helmet (the "watch" moment, in the safety section)

Still prompt:
> Studio product shot of an unbranded retro roadster motorcycle and two matte helmets on a seamless warm-grey
> backdrop, three-quarter view, soft key light, crisp reflections, photorealistic.

Video prompt (end image = the same still, so it loops back together):
> The motorcycle slowly rotates and separates into an exploded view: wheels, tank, seat and the two helmets
> float apart in clean layers with a small gap between parts. It holds, then reassembles. Locked-off camera,
> slow and precise, no cuts, product-commercial lighting.

## Shot 4: three route "flavours" (swap like the Sip Theory drinks)

One still per road, same framing for all three so the swap feels like one scene changing:

- **Undavalli Road (yellow):** "Photorealistic tree-lined village road at Undavalli, Andhra Pradesh, early
  morning, yellow sunlight, a motorcycle with two riders in helmets mid-frame, motion-blurred background."
- **Seed Access Road (blue):** "The same framing on a wide new six-lane access road in Amaravati, cool blue
  morning sky, the same motorcycle and riders."
- **Velagapudi (green):** "The same framing on a green paddy-lined road near Velagapudi, lush fields, soft
  morning mist, the same motorcycle and riders."

Optional: a 5-second clip of each with the camera tracking alongside the bike.

---

When they're ready, just tell me. I'll list your generations, download them, run
`scripts/make-frames.sh`, fill in `data/media.ts`, and the page switches over.
