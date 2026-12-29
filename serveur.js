// ================= SERVEUR PATATE - 1V1 EN LIGNE =================
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const PORT = process.env.PORT || 3000;

// salles[code] = { joueurs:[socket,socket], pseudos:['',''], duree:300, scores:[0,0], tours:[0,0], actif:0 }
const salles = {};

function genererCode() {
  const lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += lettres[Math.floor(Math.random() * lettres.length)];
  return salles[code] ? genererCode() : code;
}

io.on('connection', (socket) => {
  console.log('Joueur connecte :', socket.id);

  // CREER une salle
  socket.on('creerSalle', (data) => {
    const code = genererCode();
    salles[code] = {
      joueurs: [socket],
      pseudos: [data.pseudo || 'Joueur 1', ''],
      duree: data.duree || 300,
      scores: [0, 0],
      tours: [0, 0],
      actif: 0
    };
    socket.join(code);
    socket.emit('salleCree', { code: code, place: 0 });
    console.log('Salle creee :', code);
  });

  // REJOINDRE une salle
  socket.on('rejoindreSalle', (data) => {
    const salle = salles[data.code];
    if (!salle || salle.joueurs.length !== 1) {
      socket.emit('erreurSalle', { message: 'Salle introuvable ou pleine !' });
      return;
    }
    salle.joueurs.push(socket);
    salle.pseudos[1] = data.pseudo || 'Joueur 2';
    socket.join(data.code);

    // Les deux joueurs sont la : on lance la partie
    salle.joueurs.forEach((s, i) => {
      s.emit('partieLancee', {
        code: data.code,
        place: i,
        pseudos: salle.pseudos,
        duree: salle.duree
      });
    });
    console.log('Partie lancee dans la salle :', data.code);
  });

  // Un joueur a fini son tour de 10 secondes : il envoie son score
  socket.on('finTour', (data) => {
    for (const code in salles) {
      const salle = salles[code];
      const idx = salle.joueurs.indexOf(socket);
      if (idx === -1) continue;

      salle.scores[idx] = data.score || 0;
      salle.tours[idx]++;

      // On dit a l'autre joueur de jouer
      const autre = salle.joueurs[1 - idx];
      if (autre) autre.emit('tonTour', { scoreAdversaire: salle.scores[idx] });

      // Verification de fin de partie (temps total ecoule pour les deux)
      const tempsTotal1 = salle.tours[0] * 10;
      const tempsTotal2 = salle.tours[1] * 10;
      if (tempsTotal1 >= salle.duree && tempsTotal2 >= salle.duree) {
        let gagnant;
        if (salle.scores[0] > salle.scores[1]) gagnant = 0;
        else if (salle.scores[1] > salle.scores[0]) gagnant = 1;
        else gagnant = -1; // egalite
        salle.joueurs.forEach((s) => {
          if (s) s.emit('finPartie', {
            gagnant: gagnant,
            pseudos: salle.pseudos,
            scores: salle.scores
          });
        });
        delete salles[code];
      }
      return;
    }
  });

  socket.on('disconnect', () => {
    for (const code in salles) {
      const salle = salles[code];
      const idx = salle.joueurs.indexOf(socket);
      if (idx !== -1) {
        const adv = salle.joueurs[1 - idx];
        if (adv) adv.emit('adversaireParti', {});
        delete salles[code];
      }
    }
  });
});

server.listen(PORT, () => console.log('Serveur patate en marche sur le port ' + PORT));