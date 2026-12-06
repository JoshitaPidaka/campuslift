/**
 * CampusLift policies in plain language. They follow the approach of other ride-sharing platforms
 * in India: CampusLift is an intermediary that connects people and does not provide transport or
 * handle money. Have them reviewed by a lawyer for your registered business before relying on them.
 */
export type Policy = { title: string; intro: string; sections: { h: string; p: string[] }[] };

export const UPDATED = "6 December 2026";

export const policies: Record<string, Policy> = {
  terms: {
    title: "Terms of use",
    intro:
      "These terms are an agreement between you and CampusLift. By creating an account or using the website or app, you accept them. If you do not agree, do not use CampusLift.",
    sections: [
      {
        h: "1. What CampusLift is, and is not",
        p: [
          "CampusLift is a technology platform that lets people who already travel by motorbike or scooter share an empty pillion seat with others going the same way. We only provide the listing, search and messaging tools.",
          "CampusLift is an intermediary under the Information Technology Act, 2000. We are not a transport operator, taxi or bike-taxi service, aggregator, carrier or employer. We do not own, run or control any vehicle, and drivers are not our employees, agents or contractors.",
          "Every ride is a private arrangement made directly between a driver and a rider. Whether to offer, request, accept or take a ride is entirely your own decision.",
        ],
      },
      {
        h: "2. Who can use CampusLift",
        p: [
          "You must be 18 or older and legally able to enter a contract under Indian law.",
          "You may hold one account. The name, date of birth, phone number, email and documents you give must be true, current and your own.",
          "To offer rides you must hold a valid driving licence for the vehicle class, and the vehicle must have a valid registration certificate (RC), insurance and pollution certificate (PUC).",
        ],
      },
      {
        h: "3. Payments are offline and between you",
        p: [
          "CampusLift does not collect, hold, process or refund any money for rides. There is no in-app payment.",
          "The amount shown on a ride is only an estimate of a fair share of fuel cost (₹10 to ₹50). Drivers may mark it as negotiable. The final amount, if any, is agreed and paid directly between driver and rider, in cash or by UPI, at their own discretion and risk.",
          "Rides are for cost sharing only. Drivers must not carry riders for profit or as a commercial service. Using CampusLift to run a paid transport business is not allowed.",
          "CampusLift is not responsible for any payment, non-payment, over-payment, refund, receipt, tax or dispute between users.",
        ],
      },
      {
        h: "4. Safety is each user's responsibility",
        p: [
          "You take part in every ride at your own risk. Riding on a two-wheeler carries a risk of accident, injury, death and loss or damage to property.",
          "Drivers are solely responsible for their driving, their vehicle's condition and roadworthiness, obeying the Motor Vehicles Act, 1988 and traffic rules, and holding valid licence, RC, insurance and PUC. Both driver and rider must wear a helmet on every ride.",
          "Drivers should check that their insurance covers carrying a pillion passenger. CampusLift does not provide any insurance.",
          "Riders are responsible for deciding whether a driver, vehicle and route are suitable, and for their own belongings.",
          "Our checks of Aadhaar, licences and RCs are limited reviews of what users upload. They do not guarantee anyone's identity, background, character, driving skill or the condition of a vehicle.",
        ],
      },
      {
        h: "5. No liability",
        p: [
          "To the fullest extent permitted by law, CampusLift, its founders, team and partners are not liable for any accident, injury, death, harassment, assault, theft, loss or damage to property, delay, missed ride, cancellation, payment dispute or any other loss arising from a ride or from contact between users, whether during, before or after a ride.",
          "CampusLift is provided “as is” and “as available”, without warranties of any kind, including that it will be uninterrupted, error-free, or that any ride will be available, on time or safe.",
          "Where liability cannot be excluded by law, CampusLift's total liability to you for all claims is limited to ₹1,000.",
          "Nothing in these terms excludes liability that cannot be excluded under Indian law.",
        ],
      },
      {
        h: "6. Your promise to us (indemnity)",
        p: [
          "You agree to indemnify and hold CampusLift harmless against any claim, loss, penalty or cost (including reasonable legal fees) arising from your rides, your conduct, your vehicle, any false information you give, or your breach of these terms or of any law.",
        ],
      },
      {
        h: "7. What is not allowed",
        p: [
          "Giving false details or someone else's documents; carrying more than one pillion rider; riding without a helmet; driving under the influence of alcohol or drugs; harassment, threats or discrimination; carrying anything illegal; asking for more than an agreed cost share; or using CampusLift for any commercial transport.",
          "We may refuse, suspend or close any account, remove any listing, and share information with the police or other authorities when the law requires it or when we believe someone's safety is at risk.",
        ],
      },
      {
        h: "8. Emergencies",
        p: [
          "CampusLift is not an emergency service. In an emergency call 112 (police, fire, ambulance) first. The SOS and trip-sharing tools are aids, not a guarantee of help.",
        ],
      },
      {
        h: "9. Your account and content",
        p: [
          "Keep your login codes to yourself. You are responsible for activity on your account. You can see and sign out other devices from your profile.",
          "You give us permission to show what you post (such as rides, ratings and notes) to other users so the service can work.",
        ],
      },
      {
        h: "10. Disputes and the law",
        p: [
          "These terms are governed by the laws of India. Disputes will first be raised through the Safety centre so we can try to resolve them. If that fails, the courts of Andhra Pradesh, India have exclusive jurisdiction.",
          "Disputes between users are for those users to resolve between themselves. We may help, but have no obligation to.",
        ],
      },
      {
        h: "11. Changes",
        p: [
          "We may update these terms. We will show a notice in the app before a change that affects you takes effect. Using CampusLift after that means you accept the updated terms.",
        ],
      },
    ],
  },
  "ride-terms": {
    title: "Ride terms",
    intro:
      "The promises drivers and riders make to each other on every ride. CampusLift provides the platform only; each ride is an arrangement between the two of you.",
    sections: [
      {
        h: "Drivers",
        p: [
          "Hold a valid driving licence and keep the bike's RC, insurance and PUC current. Ride only the bike listed on your profile.",
          "Carry a helmet for your rider, wear your own, ride within speed limits and never ride after drinking.",
          "Carry one pillion rider only. Start the ride only after the rider's 4-digit pickup code matches.",
        ],
      },
      {
        h: "Riders",
        p: [
          "Be at the chosen pickup point on time, and wear a helmet for the whole ride.",
          "Share your pickup code only when you are with your driver and have checked the bike and number plate.",
          "Check out at the drop and settle any agreed cost share directly with the driver.",
        ],
      },
      {
        h: "Cost share",
        p: [
          "The estimate shown is a guide to a fair share of fuel, not a fare. If the driver marked it negotiable, agree the amount before you set off.",
          "Pay the driver directly, in cash or by UPI. CampusLift never asks for, takes or refunds money, and will never ask you to pay through us.",
        ],
      },
      {
        h: "Cancelling",
        p: ["Cancel in the app as early as you can. Repeated late cancellations or no-shows may pause your account."],
      },
      {
        h: "Responsibility",
        p: [
          "You ride at your own risk. CampusLift is not responsible for accidents, injury, loss, theft, damage, delays or disputes during or after a ride. See the Terms of use.",
        ],
      },
    ],
  },
  privacy: {
    title: "Privacy notice",
    intro:
      "What we collect, why, who sees it and your rights under the Digital Personal Data Protection Act, 2023. We collect only what we need to run safer shared rides.",
    sections: [
      {
        h: "What we collect",
        p: [
          "Account: your name, email address or mobile number (whichever you sign in with), date of birth, gender, optional course or work, and emergency contact.",
          "Verification: the documents you upload (Aadhaar, driving licence, vehicle RC, and optionally college ID or insurance) and your bike's model, colour and number plate.",
          "Activity: rides you publish, request or take, ratings, reports you raise, the devices you are signed in on (type of device and when it was last used), and your live location only while you choose to share it during a ride.",
        ],
      },
      {
        h: "Aadhaar",
        p: [
          "Please upload the masked Aadhaar from the UIDAI website, which shows only the last four digits. We ask you to type only those four digits.",
          "We use your Aadhaar only to confirm your name and that you are a real person. We never store your full Aadhaar number. Once our team has verified it, the uploaded image is deleted and we keep only “verified” and the last four digits.",
          "We do not use Aadhaar for authentication with UIDAI and do not share it with anyone.",
        ],
      },
      {
        h: "Who sees what",
        p: [
          "Other users see your first name, optional course or work, bike, verification badges, ratings and trust record.",
          "Your mobile number is shared only with the other person on a confirmed ride.",
          "Our review team sees uploaded documents to verify them.",
          "Before our team looks, an AI model (currently Llama, made by Meta, run on Cloudflare's Workers AI) reads each upload, so we can tell you straight away about a blurry photo or the wrong document. It only gives our team notes; a person makes every decision. The document is sent to the AI service only for this check, and the service does not use it to train its models.",
          "Place search and location names come from Ola Maps (or, as a backup, the free OpenStreetMap services), and the maps are OpenStreetMap maps. If we switch to Google Maps, Google provides all three. When you search for a place or tap “Use my current location”, what you typed or that spot's coordinates go to the map service so it can find or name the place. Your name and account details are not sent with it.",
          "To confirm a driving licence or vehicle RC, our team looks up its number on Parivahan, the Government of India's transport site. Once we have decided, we keep only the last four characters of the number and delete your date of birth from our notes.",
          "We share information with the police or other authorities only when the law requires it or someone's safety is at risk.",
        ],
      },
      {
        h: "How long we keep it",
        p: [
          "Ride history and reports are kept for 12 months for safety, then deleted. Verification results are kept while your account is open. You can ask us to delete your account at any time.",
        ],
      },
      {
        h: "Your rights and choices",
        p: [
          "You can download a copy of your data, turn live location sharing off, and see your consent history from the Safety centre.",
          "You can ask us to correct or delete your data, withdraw consent, or raise a grievance from the Safety centre (Report an issue, category “Account or documents”). We reply within 15 days.",
        ],
      },
    ],
  },
  refunds: {
    title: "Payments and refunds",
    intro: "CampusLift is free to use and does not take, hold or refund any money.",
    sections: [
      {
        h: "Paying for a ride",
        p: [
          "There is no in-app payment. Any cost share is agreed and paid directly between rider and driver, in cash or by UPI.",
          "The amount on a ride is an estimate. If a ride does not happen, nothing is owed.",
          "CampusLift will never ask you to pay us, or to pay anyone through us.",
        ],
      },
      {
        h: "Disagreements",
        p: [
          "Payment disagreements are between the rider and driver. You can report one from the Safety centre and our team may help both sides talk, but CampusLift is not responsible for recovering or refunding any money.",
        ],
      },
    ],
  },
  safety: {
    title: "Safety centre",
    intro: "How CampusLift helps keep rides safer, and what to do if something goes wrong. These tools help, but your safety on a ride is your own responsibility.",
    sections: [
      {
        h: "Before the ride",
        p: [
          "Everyone verifies their Aadhaar. Drivers also verify their driving licence and vehicle RC. Look for the badge on every ride card.",
          "Prefer pickup points marked as approved zones: busy, lit and easy to find.",
          "Check the bike model and number plate on the ride screen before you get on.",
        ],
      },
      {
        h: "During the ride",
        p: [
          "Helmets for both of you. The driver ticks the helmet check before the ride can start.",
          "The 4-digit pickup code makes sure you are with the right person.",
          "Share your trip with someone you trust. Hold SOS to call 112.",
        ],
      },
      {
        h: "After the ride",
        p: ["Rate every ride. Report anything that went wrong from the Safety centre; urgent reports go to the top of our queue."],
      },
    ],
  },
  guidelines: {
    title: "Community guidelines",
    intro: "Five promises everyone on CampusLift makes.",
    sections: [
      {
        h: "The rules",
        p: [
          "Be 18 or older and truthful about who you are.",
          "Wear a helmet, both of you, every ride.",
          "Agree any cost share directly and pay it offline. It is fuel money, not a fare.",
          "Remember CampusLift only connects people; each ride is your own choice and risk.",
          "Share the pickup code only in person, cancel early, and report anything unsafe.",
        ],
      },
    ],
  },
  grievance: {
    title: "Report a problem",
    intro: "Tell us about a safety issue, a payment disagreement or anything else that went wrong.",
    sections: [
      { h: "In an emergency", p: ["Call 112 first. During a ride, hold the SOS button in the Safety centre or on the ride screen."] },
      {
        h: "Everything else",
        p: [
          "Raise a report from the Safety centre in the app. You get a case number and can follow its status under “Your tickets”.",
          "Grievance officer: we acknowledge every grievance within 24 hours and aim to resolve it within 15 days, as required by the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.",
        ],
      },
    ],
  },
};
