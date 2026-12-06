/**
 * CampusLift policies in plain language. Have them reviewed by a lawyer for your
 * registered business before relying on them.
 */
export type Policy = { title: string; intro: string; sections: { h: string; p: string[] }[] };

export const UPDATED = "6 December 2026";

export const policies: Record<string, Policy> = {
  terms: {
    title: "Terms of use",
    intro: "CampusLift helps students who already ride to campus share their empty pillion seat with other students going the same way.",
    sections: [
      { h: "Who can use it", p: ["Students and staff aged 18 or over, with a working email address and mobile number.", "One account per person. Your details must be true and your own."] },
      { h: "What CampusLift is", p: ["A platform that connects students. CampusLift is not a transport operator, taxi service or employer of drivers.", "Drivers decide their own routes, times and pickup points. Riders choose whether to request a seat."] },
      { h: "Cost sharing", p: ["The amount shown is a share of fuel cost, capped at ₹50 a trip. Drivers must not ride for profit.", "Riders pay drivers directly by UPI or cash after the ride. CampusLift does not handle ride payments."] },
      { h: "Your account", p: ["Keep access to your email to yourself. Tell us at once if you think someone else used your account.", "We may pause or close accounts that break these terms or the community guidelines."] },
      { h: "Changes", p: ["We will tell you in the app before changing these terms in a way that affects you."] },
    ],
  },
  "ride-terms": {
    title: "Ride terms",
    intro: "The promises drivers and riders make to each other on every ride.",
    sections: [
      { h: "Drivers", p: ["Hold a valid driving licence, and keep the bike's RC, insurance and PUC current.", "Carry a helmet for the rider and ride within speed limits.", "Start the ride only after entering the rider's 4-digit pickup code."] },
      { h: "Riders", p: ["Be at the chosen pickup point on time and wear the helmet.", "Share your pickup code only when you are with your driver.", "Check out at the drop and pay the cost share shown."] },
      { h: "Cancelling", p: ["Cancel in the app as early as you can. Repeated late cancellations may pause your account."] },
    ],
  },
  privacy: {
    title: "Privacy notice",
    intro: "What we collect, why we collect it, and who sees it.",
    sections: [
      { h: "What we collect", p: ["Your email, name, mobile number, programme and emergency contact.", "Documents you upload to verify yourself, which only our review team can open. If you verify through DigiLocker, we receive only the document type, issuer, a masked number and validity.", "Trips you publish or book, and your live location only while you choose to share it during a ride."] },
      { h: "Who sees what", p: ["Other users see your first name, programme, bike and verification badges.", "Your mobile number is shared only with the other person on a confirmed ride.", "Our review team sees uploaded documents to verify them.", "Before our team looks, an AI model (currently Gemini, made by Google, reached through Vercel's AI Gateway) reads each upload, so we can tell you straight away about a blurry photo or the wrong document. It only gives our team notes; a person makes every decision. The document is sent to the AI service only for this check, and the service does not use it to train its models.", "To confirm a driving licence or vehicle RC, our team looks up its number on Parivahan, the Government of India's transport site. Once we have decided, we keep only the last four characters of the number and delete your date of birth from our notes."] },
      { h: "How long we keep it", p: ["Ride history is kept for 12 months for safety reports, then deleted. You can ask us to delete your account at any time."] },
    ],
  },
  refunds: {
    title: "Payments and refunds",
    intro: "CampusLift does not take or hold any ride payments.",
    sections: [
      { h: "Paying for a ride", p: ["Riders pay the driver directly, by UPI or cash, after checking out.", "If a ride does not happen, nothing is owed."] },
      { h: "Disagreements", p: ["If you disagree about a payment, report it and our team will help both sides."] },
    ],
  },
  safety: {
    title: "Safety centre",
    intro: "How CampusLift keeps rides safer, and what to do if something goes wrong.",
    sections: [
      { h: "Before the ride", p: ["Drivers verify their driving licence and RC before they can offer rides. Look for the badge on every ride card.", "Check the bike model and number plate on the ride screen before you get on."] },
      { h: "During the ride", p: ["The 4-digit pickup code makes sure you are with the right person.", "Share your trip from the ride screen with a friend.", "Hold the SOS button to alert our team with your location and call 112."] },
      { h: "After the ride", p: ["Rate every ride. Low ratings are reviewed by our team."] },
    ],
  },
  guidelines: {
    title: "Community guidelines",
    intro: "Five promises everyone on CampusLift makes.",
    sections: [
      { h: "The rules", p: ["Be truthful about who you are.", "Wear a helmet, every ride.", "Treat the cost share as fuel money, not a fare.", "Share the pickup code only in person.", "Cancel early and report anything unsafe."] },
    ],
  },
  grievance: {
    title: "Report a problem",
    intro: "Tell us about a safety issue, a payment dispute or anything else that went wrong.",
    sections: [
      { h: "In an emergency", p: ["Call 112 first. During a ride, hold the SOS button on the ride screen."] },
      { h: "Everything else", p: ["Email us from your registered address with the date of the ride and what happened. We reply within two working days."] },
    ],
  },
};
