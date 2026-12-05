/**
 * Plain-language policy drafts for the VIT-AP pilot.
 * They are starting points written for students and still need review by the university and a lawyer.
 */
export type Policy = { title: string; intro: string; sections: { h: string; p: string[] }[] };

export const policies: Record<string, Policy> = {
  terms: {
    title: "Terms of use",
    intro: "CampusLift helps students who already ride to campus share their empty pillion seat with other students going the same way.",
    sections: [
      { h: "Who can use it", p: ["Current students and staff of the pilot campus, aged 18 or over, with a working email and phone number.", "One account per person. Your details must be true and your own."] },
      { h: "What CampusLift is", p: ["A noticeboard and matching tool between students. We are not a transport operator, taxi service or employer of drivers.", "Drivers decide their own routes, times and pickup pins. Riders choose whether to request a seat."] },
      { h: "Cost sharing", p: ["The amount shown is a share of fuel cost, capped at ₹50 a trip. It must not be run for profit.", "Riders pay drivers directly by UPI or cash after the ride. CampusLift does not handle money during the pilot."] },
      { h: "Your account", p: ["Keep your email login to yourself. Tell us at once if you think someone else used your account.", "We can pause or close accounts that break these terms or the community rules."] },
      { h: "Changes", p: ["We will tell you in the app before changing these terms in a way that affects you."] },
    ],
  },
  "ride-terms": {
    title: "Ride terms",
    intro: "The promises drivers and riders make to each other for every ride.",
    sections: [
      { h: "Drivers", p: ["Hold a valid driving licence, and keep the bike's RC, insurance and PUC current.", "Carry a helmet for the rider and ride within speed limits.", "Start the ride only after entering the rider's 4-digit pickup code."] },
      { h: "Riders", p: ["Be at the chosen pin on time and wear the helmet.", "Share your pickup code only when you are with your driver.", "Check out at the drop and pay the cost share shown."] },
      { h: "Cancelling", p: ["Cancel in the app as early as you can. Repeated late cancellations may pause your account."] },
    ],
  },
  privacy: {
    title: "Privacy notice",
    intro: "What we collect, why, and who sees it.",
    sections: [
      { h: "What we collect", p: ["Your email, name, phone number, programme, and emergency contact.", "From DigiLocker, only the document type, issuer, a masked number and validity. Uploaded documents are stored for an admin to check.", "Trip details you publish or book, and your live location only while you choose to share it during a ride."] },
      { h: "Who sees what", p: ["Other students see your first name, programme, bike and verification badges.", "Your phone number is shared only with the other person on a confirmed ride.", "Pilot admins can see uploaded documents to verify them."] },
      { h: "How long we keep it", p: ["Ride history is kept for 12 months for safety reports, then deleted. You can ask us to delete your account at any time."] },
    ],
  },
  refunds: {
    title: "Payments and refunds",
    intro: "During the pilot, CampusLift does not take or hold any money.",
    sections: [
      { h: "Paying for a ride", p: ["Riders pay the driver directly, by UPI or cash, after checking out.", "If a ride does not happen, nothing is owed."] },
      { h: "Disagreements", p: ["If you disagree about a payment, use the grievance page and a pilot admin will help both sides."] },
    ],
  },
  safety: {
    title: "Safety centre",
    intro: "How CampusLift keeps rides safer, and what to do if something goes wrong.",
    sections: [
      { h: "Before the ride", p: ["Drivers are verified with DigiLocker before they can publish. Look for the badge on every ride card.", "Check the bike model and plate on the ride screen before you get on."] },
      { h: "During the ride", p: ["The 4-digit pickup code makes sure you are with the right person.", "Share your trip from the ride screen with a friend.", "Hold the SOS button to alert pilot admins with your location and call 112."] },
      { h: "After the ride", p: ["Rate every ride. Low ratings are reviewed by the pilot team."] },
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
    intro: "Tell the pilot team about a safety issue, a payment dispute or anything else that went wrong.",
    sections: [
      { h: "In an emergency", p: ["Call 112 first. During a ride, hold the SOS button on the ride screen."] },
      { h: "Everything else", p: ["Write to the pilot team from your registered email with the date of the ride and what happened. We reply within two working days."] },
    ],
  },
};
