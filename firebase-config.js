// Firebase settings shared by both Super Bowl boards.
// The Web API key is not a secret: Firebase web keys are meant to be in page code.
// Security comes from the Realtime Database rules and the commissioner sign-in.
window.LGTM_FIREBASE = {
  signupWebhook: 'https://hooks.zapier.com/hooks/catch/28716797/CpeTWBJeeERVp9iFQ/',
  databaseURL: 'https://super-bowl-xli-default-rtdb.firebaseio.com',
  apiKey: 'AIzaSyBpora3vgbUNH1_p75B3ewxdv9CHSg_u40',
};

window.playoffRounds = [
  {
    "title": "Wild Card",
    "date": "Jan 16–18, 2027",
    "firebasePath": "playoffs/board",
    "id": "wild-card"
  },
  {
    "title": "Divisional",
    "date": "Jan 23–24, 2027",
    "firebasePath": "playoffs/divisional",
    "id": "divisional"
  },
  {
    "title": "Conference",
    "date": "Jan 31, 2027",
    "firebasePath": "playoffs/conference",
    "id": "conference"
  }
];
