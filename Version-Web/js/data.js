/* =====================================================================
   SimulAPI 2.0 — données pédagogiques
   Programmes d'exemple, exercices guidés et palettes de contacts.
   Tous les fichiers sont classiques (pas de modules ES) : l'application
   fonctionne aussi bien depuis un serveur que depuis un fichier local.
   ===================================================================== */
(function () {
  "use strict";

  var S = window.SimulAPI = window.SimulAPI || {};

  S.VERSION = "2.0.0";
  S.APP_NAME = "SimulAPI";
  S.OWNER = "Med Lemsyeh";
  S.WEBSITE = "https://www.joussour.ma";
  S.STORAGE_KEY = "simulapi.program.v2";

  S.INPUTS = ["I1", "I2", "I3", "I4", "I5", "I6", "I7", "I8"];
  S.OUTPUTS = ["Q1", "Q2", "Q3", "Q4"];
  S.MEMORIES = ["M1", "M2", "M3", "M4"];
  S.TIMERS = ["T1", "T2"];

  S.CONTACT_GROUPS = [
    { label: "Entrées", items: S.INPUTS },
    { label: "Sorties", items: S.OUTPUTS },
    { label: "Mémoires", items: S.MEMORIES },
    { label: "Minuteries", items: S.TIMERS }
  ];

  S.COIL_TARGETS = S.OUTPUTS.concat(S.MEMORIES, S.TIMERS);

  /* ------------------------------------------------------------------
     Programmes d'exemple
     ------------------------------------------------------------------
     expr   : équation ladder (contacts) — ET = ".", OU = "+", NF = "!"
     coil   : bobine pilotée
     type   : normal | set | reset
     preset : durée en secondes pour les bobines T1 / T2
     ------------------------------------------------------------------ */
  S.EXAMPLES = [
    {
      id: "lampe",
      name: "Lampe simple",
      summary: "Q1 s'allume quand I1 est actif.",
      notes: "Le contact I1 est en série avec la bobine Q1 : Q1 recopie l'état de I1.",
      rungs: [
        { expr: "I1", coil: "Q1", type: "normal", preset: 2 }
      ]
    },
    {
      id: "auto-maintien",
      name: "Auto-maintien",
      summary: "Une impulsion sur I1 allume Q1 ; I2 coupe Q1.",
      notes: "La branche (I1 + Q1) garde Q1 alimenté après le relâchement de I1. Le contact NF !I2 sert d'arrêt.",
      rungs: [
        { expr: "(I1 + Q1).!I2", coil: "Q1", type: "normal", preset: 2 }
      ]
    },
    {
      id: "escalier",
      name: "Escalier temporisé",
      summary: "Q1 s'allume 2 s après I1 grâce à la minuterie T1.",
      notes: "I1 lance T1 (2 s). Quand T1 est terminée, son contact ferme la seconde rangée et allume Q1.",
      rungs: [
        { expr: "I1", coil: "T1", type: "normal", preset: 2 },
        { expr: "T1", coil: "Q1", type: "normal", preset: 2 }
      ]
    },
    {
      id: "clignotant",
      name: "Feu clignotant",
      summary: "Une impulsion sur I1 démarre le clignotement ; I2 l'arrête.",
      notes: "I1 mémorise le démarrage dans M1. Les deux minuteries se relancent ensuite mutuellement, sans aucune action de la souris. Le contact !I2 coupe la séquence.",
      rungs: [
        { expr: "(I1 + M1).!I2", coil: "M1", type: "normal", preset: 2 },
        { expr: "M1.!T2", coil: "T1", type: "normal", preset: 1 },
        { expr: "T1", coil: "T2", type: "normal", preset: 1 },
        { expr: "T1", coil: "Q1", type: "normal", preset: 2 }
      ]
    },
    {
      id: "securite",
      name: "Commande sécurisée",
      summary: "Q1 s'allume avec I1, mais un défaut sur I2 coupe tout.",
      notes: "L'auto-maintien (I1 + Q1) est mis en série avec !I2. Q2 signale le défaut.",
      rungs: [
        { expr: "(I1 + Q1).!I2", coil: "Q1", type: "normal", preset: 2 },
        { expr: "I2", coil: "Q2", type: "normal", preset: 2 }
      ]
    },
    {
      id: "combinatoire",
      name: "Ladder combinatoire",
      summary: "Q1 = I1.I2 + I3.I4 et Q2 = (I1+I2).(I3+I4).",
      notes: "Nouveauté 2.0 : les expressions mélangent séries et parallèles, avec parenthèses. C'est exactement la forme (a.b + c.d) demandée.",
      rungs: [
        { expr: "I1.I2 + I3.I4", coil: "Q1", type: "normal", preset: 2 },
        { expr: "(I1 + I2).(I3 + I4)", coil: "Q2", type: "normal", preset: 2 }
      ]
    },
    {
      id: "feux-grafcet",
      name: "Feux tricolores (GRAFCET)",
      summary: "Séquence automatique rouge → vert → orange, traduite en ladder.",
      notes: "GRAFCET : M1 (rouge, T1 = 4 s) → M2 (vert, T2 = 3 s) → M3 (orange, T1 = 1 s) → M1. Les étapes sont des mémoires M1..M3 ; les transitions utilisent les minuteries. Q3 = rouge, Q1 = vert, Q2 = orange.",
      grafcet: [
        "M1 : feu rouge — Q3 — T1 = 4 s",
        "M2 : feu vert — Q1 — T2 = 3 s",
        "M3 : feu orange — Q2 — T1 = 1 s",
        "M3.T1 → M1 (retour au rouge)"
      ],
      rungs: [
        { expr: "!M1.!M2.!M3", coil: "M1", type: "set", preset: 2 },
        { expr: "M1", coil: "T1", type: "normal", preset: 4 },
        { expr: "M1.T1", coil: "M2", type: "set", preset: 2 },
        { expr: "M1.T1", coil: "M1", type: "reset", preset: 2 },
        { expr: "M2", coil: "T2", type: "normal", preset: 3 },
        { expr: "M2.T2", coil: "M3", type: "set", preset: 2 },
        { expr: "M2.T2", coil: "M2", type: "reset", preset: 2 },
        { expr: "M3", coil: "T1", type: "normal", preset: 1 },
        { expr: "M3.T1", coil: "M1", type: "set", preset: 2 },
        { expr: "M3.T1", coil: "M3", type: "reset", preset: 2 },
        { expr: "M1", coil: "Q3", type: "normal", preset: 2 },
        { expr: "M2", coil: "Q1", type: "normal", preset: 2 },
        { expr: "M3", coil: "Q2", type: "normal", preset: 2 }
      ]
    },
    {
      id: "portail-grafcet",
      name: "Portail automatique (GRAFCET)",
      summary: "Ouverture et fermeture automatiques avec fins de course et sécurité.",
      notes: "GRAFCET : M1 (fermé) → M2 (ouverture, T1 = 6 s) → M3 (ouvert) → M4 (fermeture, T2 = 6 s) → M1. I1 = ouvrir, I2 = fermer, I3 = fin de course ouvert, I4 = fin de course fermé, I5 = obstacle. Q1 = moteur ouverture, Q2 = moteur fermeture, Q3 = mouvement, Q4 = voyant ouvert.",
      grafcet: [
        "M1 : portail fermé (attente)",
        "M1.I1 → M2 : ouverture — Q1 — T1 = 6 s",
        "M2.(I3 + T1).!I5 → M3 : portail ouvert — Q4",
        "M3.I2 → M4 : fermeture — Q2 — T2 = 6 s",
        "M4.(I4 + T2).!I5 → M1 : retour fermé"
      ],
      rungs: [
        { expr: "!M1.!M2.!M3.!M4", coil: "M1", type: "set", preset: 2 },
        { expr: "M1.I1.!I5", coil: "M2", type: "set", preset: 2 },
        { expr: "M1.I1.!I5", coil: "M1", type: "reset", preset: 2 },
        { expr: "M2", coil: "T1", type: "normal", preset: 6 },
        { expr: "M2.(I3 + T1).!I5", coil: "M3", type: "set", preset: 2 },
        { expr: "M2.(I3 + T1).!I5", coil: "M2", type: "reset", preset: 2 },
        { expr: "M3.I2.!I5", coil: "M4", type: "set", preset: 2 },
        { expr: "M3.I2.!I5", coil: "M3", type: "reset", preset: 2 },
        { expr: "M4", coil: "T2", type: "normal", preset: 6 },
        { expr: "M4.(I4 + T2).!I5", coil: "M1", type: "set", preset: 2 },
        { expr: "M4.(I4 + T2).!I5", coil: "M4", type: "reset", preset: 2 },
        { expr: "M2.!I5", coil: "Q1", type: "normal", preset: 2 },
        { expr: "M4.!I5", coil: "Q2", type: "normal", preset: 2 },
        { expr: "M2 + M4", coil: "Q3", type: "normal", preset: 2 },
        { expr: "M3", coil: "Q4", type: "normal", preset: 2 }
      ]
    }
  ];

  S.DEFAULT_EXAMPLE = "auto-maintien";

  /* ------------------------------------------------------------------
     Exercices guidés
     ------------------------------------------------------------------ */
  S.EXERCISES = [
    {
      id: "ex1",
      number: 1,
      title: "Lampe simple",
      exampleId: "lampe",
      objective: "Faites en sorte que Q1 s'allume quand I1 est activé.",
      hint: "Chargez « Lampe simple », puis cliquez sur I1. Q1 doit suivre I1.",
      steps: ["Charger l'exemple Lampe simple.", "Activer I1 : Q1 doit passer à ON.", "Couper I1 : Q1 doit repasser à OFF."]
    },
    {
      id: "ex2",
      number: 2,
      title: "Auto-maintien",
      exampleId: "auto-maintien",
      objective: "Q1 doit rester allumée après une impulsion sur I1, jusqu'à l'appui sur I2.",
      hint: "La branche (I1 + Q1) maintient Q1 ; !I2 coupe l'auto-maintien.",
      steps: ["Activer puis désactiver I1 : Q1 reste ON.", "Activer I2 pour couper Q1."]
    },
    {
      id: "ex3",
      number: 3,
      title: "Escalier temporisé",
      exampleId: "escalier",
      objective: "Après activation de I1, Q1 doit s'allumer avec un retard de 2 s (minuterie T1).",
      hint: "I1 lance T1. Le contact T1 allume Q1 lorsque la tempo est terminée.",
      steps: ["Activer I1.", "Attendre la fin de T1.", "Quand T1 est terminée, Q1 s'allume."]
    },
    {
      id: "ex4",
      number: 4,
      title: "Feu clignotant",
      exampleId: "clignotant",
      objective: "Observez Q1 changer d'état plusieurs fois grâce aux minuteries, sans déplacer la souris.",
      hint: "Cliquez une seule fois sur « Impulsion » (I1) : les deux minuteries se relancent seules. I2 arrête la séquence.",
      steps: ["Charger « Feu clignotant ».", "Cliquer sur Impulsion I1.", "Laisser la simulation tourner quelques secondes sans bouger la souris.", "Q1 doit avoir changé d'état au moins 4 fois."]
    },
    {
      id: "ex5",
      number: 5,
      title: "Commande sécurisée",
      exampleId: "securite",
      objective: "Q1 s'allume avec I1, mais un défaut sur I2 doit couper Q1.",
      hint: "Mettez !I2 en série avec l'auto-maintien (I1 + Q1).",
      steps: ["Activer I1 : Q1 s'allume.", "Activer I2 (défaut) : Q1 doit s'éteindre."]
    },
    {
      id: "ex6",
      number: 6,
      title: "Ladder combinatoire (a.b + c.d)",
      exampleId: "combinatoire",
      objective: "Vérifiez que Q1 = I1.I2 + I3.I4 et que Q2 = (I1+I2).(I3+I4).",
      hint: "Testez I1+I2 ensemble, puis I3+I4 ensemble, puis des combinaisons incomplètes.",
      steps: ["Activer I1 et I2 : Q1 doit être ON.", "Activer seulement I1 : Q1 doit être OFF.", "Activer I3 et I4 : Q1 doit être ON.", "Tester au moins 4 combinaisons différentes."]
    },
    {
      id: "ex7",
      number: 7,
      title: "Feux tricolores (GRAFCET)",
      exampleId: "feux-grafcet",
      objective: "Observez la séquence GRAFCET : rouge (Q3), vert (Q1), orange (Q2), puis retour au rouge.",
      hint: "La séquence est automatique : les minuteries T1 et T2 enchaînent les étapes M1, M2 et M3.",
      steps: ["Charger le programme GRAFCET.", "Observer Q3 (rouge), puis Q1 (vert), puis Q2 (orange).", "Vérifier le retour au rouge."]
    },
    {
      id: "ex8",
      number: 8,
      title: "Portail automatique (GRAFCET)",
      exampleId: "portail-grafcet",
      objective: "Commander l'ouverture avec I1, puis la fermeture avec I2 ; vérifier les fins de course et la sécurité.",
      hint: "I1 ouvre (Q1), I2 ferme (Q2), I5 coupe le mouvement en cas d'obstacle. Les fins de course I3/I4 valident les positions.",
      steps: ["Cliquer sur I1 : le portail s'ouvre (Q1).", "Attendre l'ouverture ou activer I3.", "Cliquer sur I2 : le portail se ferme (Q2).", "Tester I5 comme obstacle."]
    }
  ];

  S.findExample = function (id) {
    for (var i = 0; i < S.EXAMPLES.length; i++) {
      if (S.EXAMPLES[i].id === id) return S.EXAMPLES[i];
    }
    return null;
  };

  S.findExercise = function (id) {
    for (var i = 0; i < S.EXERCISES.length; i++) {
      if (S.EXERCISES[i].id === id) return S.EXERCISES[i];
    }
    return null;
  };

  S.clone = function (value) {
    return JSON.parse(JSON.stringify(value));
  };
})();
