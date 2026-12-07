# Régie · JT du Var

Régie de diffusion pour le **JT du Var** (2e Sommet de l’IA du Var, 8 décembre 2026, Toulon).
Elle sert à une seule chose : **lancer la bonne vidéo sur l’écran de la salle, en plein écran, avec un bon son, et avoir une solution immédiate si quelque chose se passe mal.**

- **Côté admin, la régie** (`index.html`) : sur l’écran de l’ordinateur, en deux onglets :
  - **1 Préparer** : charger les 4 vidéos, tester l’écran et le son, cocher la liste de vérification (compteur sur 8) ;
  - **2 Diffuser** : le conducteur (les 4 vidéos, la suivante est signalée « À suivre ») et le **retour de l’écran de la salle** (image en direct, temps restant, heure de fin). Tout tient sur un écran de 1280 × 720, sans défiler.
- **Côté public, l’écran** (`ecran.html`) : sur le projecteur, en plein écran. Il n’affiche que la vidéo, l’écran d’attente, du noir ou la mire. Aucun bouton n’y est visible.

Aucun serveur, aucun compte, aucune donnée envoyée sur internet. Les vidéos restent **dans le navigateur de l’ordinateur de diffusion**.

---

## Les 4 vidéos

| N° | Emplacement | Moment |
|---|---|---|
| 1 | Vidéo d’entrée | Ouverture, 9 h 30 |
| 2 | Vidéo de l’après-midi | Reprise, 14 h 00 |
| 3 | Vidéo de clôture | Clôture, 16 h 30 |
| 4 | Clôture de secours | Plan B, si la clôture échoue |

**Format conseillé : MP4 (H.264 + son AAC).** La 4K passe très bien sur un ordinateur récent. Préparez aussi une copie **Full HD (1920×1080)** de chaque vidéo : c’est le plan B si l’ordinateur de diffusion saccade en 4K.
Pour convertir gratuitement, utilisez [HandBrake](https://handbrake.fr), préréglage « Fast 1080p30 » ou « Super HQ 2160p60 4K ».

---

## L’écran d’attente : VARIA en direct

Entre les vidéos, l’écran de la salle affiche au choix (menu **Attente** dans « Diffuser ») :

- **VARIA en direct** (par défaut) : la page mascotte (`attente/mascotte.html`) avec l’heure, le programme « en direct / à venir », les annonces aux bons horaires, la web app et le QR code. Elle se met en pause pendant chaque vidéo (ni image 3D, ni voix) et reprend à la fin.
- **Boucle vidéo** : la boucle MP4 chargée dans la 5e case « Attente (boucle) ».
- **Écran fixe** : le logo et le titre, comme avant.

Le bouton **« Attente : avec / sans le son »** coupe la voix de VARIA sans toucher au son des vidéos.
Le moteur 3D est dans `vendor/three/` : tout fonctionne hors ligne après une première visite.

---

## Mettre la régie sur GitHub (une fois)

1. Créez un dépôt sur GitHub, ici `JT-VAR-2050-attente`.
2. Envoyez ces fichiers dans le dépôt, par glisser-déposer sur la page du dépôt (« Add file › Upload files »), ou en ligne de commande :
   ```bash
   git init
   git add .
   git commit -m "Régie JT du Var"
   git branch -M main
   git remote add origin https://github.com/divineanderas-ux/JT-VAR-2050-attente.git
   git push -u origin main
   ```
3. Dans le dépôt, ouvrez **Settings › Pages**, choisissez la branche `main`, dossier `/ (root)`, puis enregistrez.
4. Après une minute environ, la régie est accessible à l’adresse `https://divineanderas-ux.github.io/JT-VAR-2050-attente/`.

Les vidéos ne sont **pas** envoyées sur GitHub (fichiers ignorés par `.gitignore`). Elles se chargent dans la régie, sur l’ordinateur de diffusion.

## Utiliser la régie sans internet

Après une première visite de l’adresse GitHub, la régie fonctionne aussi hors ligne : elle est gardée en cache.
Pour une installation 100 % locale, téléchargez le dépôt (bouton « Code › Download ZIP »), décompressez-le, puis lancez :

- sur Mac : double-clic sur `lancer-mac.command` (au premier lancement, clic droit › Ouvrir) ;
- sur Windows : double-clic sur `lancer-windows.bat`.

Les deux nécessitent Python 3, déjà présent sur Mac ; sur Windows, l’installer depuis python.org.
La régie s’ouvre alors à l’adresse `http://localhost:8080`.

> Le simple double-clic sur `index.html` ne suffit pas : le navigateur bloque certaines fonctions pour les fichiers ouverts directement. Passez par GitHub Pages ou par les lanceurs.

---

## Le jour J

**Matériel :** ordinateur de diffusion branché sur secteur, câble HDMI vers le projecteur, son vers les enceintes de la salle (par le HDMI ou une sortie jack vers la table de mixage), **Google Chrome**.

### La veille ou le matin (30 minutes), onglet « 1 Préparer »
1. Ouvrez la régie dans Chrome et chargez les 4 vidéos : glissez chaque fichier sur sa carte. La carte affiche « Prête », avec la durée et la définition.
2. Cliquez sur **Ouvrir l’écran de diffusion**, glissez la fenêtre sur le projecteur, puis **cliquez dedans** : elle passe en plein écran et le son est autorisé. Le voyant en haut passe à « Écran connecté ».
3. Cliquez sur **Mire** : le cadre blanc doit être entièrement visible sur le projecteur. Cliquez de nouveau sur Mire pour revenir à l’écran d’attente.
4. Cliquez sur **Bip de test** et réglez le volume pour qu’on l’entende au fond de la salle.
5. **Répétition** : bouton « Tester sur l’écran » de chaque vidéo, puis `Échap` deux fois pour revenir à l’attente.
6. Cochez la liste **Vérifier** (les 4 premières lignes se cochent toutes seules), puis « Passer en diffusion ».
7. Copiez les 4 vidéos sur une **clé USB** et installez **VLC** : c’est le plan C.

### Pendant l’événement (onglet « 2 Diffuser »)
- Cliquez sur **Lancer** : le bouton passe à l’orange, « Confirmer ». **Recliquez** dans les 4 secondes. Toutes les actions qui interrompent la salle (lancer, attente, noir, début, retirer) demandent ce double clic, sans fenêtre « OK / Annuler ».
- La vidéo suivante est marquée **À suivre** ; celles déjà passées sont marquées **Diffusée** avec l’heure. « Remettre à zéro » efface ces marques. Les tests faits dans « Préparer » ne comptent pas comme diffusés.
- La régie affiche le **retour de l’écran** (une image toutes les 2 s), le **temps restant** (rouge dans les 10 dernières secondes) et l’**heure de fin prévue**. La pastille en haut indique « En direct · temps restant » depuis les deux onglets.
- À la fin de la vidéo, l’écran revient automatiquement à l’**écran d’attente**.

### Raccourcis clavier (dans la fenêtre de régie)
| Touche | Action |
|---|---|
| `1` à `4` | Lancer une vidéo (appuyer deux fois) |
| `Espace` | Pause / reprise |
| `Échap` | Écran d’attente (deux fois pendant une vidéo) ; annule une confirmation en cours |
| `N` | Écran noir |
| `M` | Mire |
| `B` | Bip de test |
| `←` `→` | Reculer / avancer de 10 s |

---

## Si quelque chose ne va pas

La régie surveille l’écran en permanence et affiche le problème **avec les solutions en un clic** :

| Problème | Ce que fait la régie | Que faire |
|---|---|---|
| La vidéo se bloque ou s’arrête | Bandeau rouge sur le retour écran | **Relancer au même moment** ; pendant la clôture : **Passer à la clôture de secours** |
| L’écran n’est plus connecté | Voyant rouge | **Ouvrir l’écran de diffusion**, recliquer dans l’écran |
| Pas de son | Message « son bloqué » ou rien d’entendu | Recliquer dans l’écran, **Bip de test**, régler la sortie son de l’ordinateur sur HDMI ou les enceintes |
| L’image saccade | Message « images perdues » | Fermer les autres applications, brancher le secteur, charger la version Full HD |
| L’écran n’est pas en plein écran | Message | Cliquer dans l’écran et appuyer sur `F` |
| Deux écrans ouverts | Message | Fermer celui qui n’est pas sur le projecteur |
| Le navigateur plante | — | Relancer Chrome et la régie : les vidéos sont conservées. Sinon, plan C : VLC depuis la clé USB (double-clic sur la vidéo, puis `F`) |

Le bouton **Aide** de la régie reprend ces solutions pas à pas.

---

## Comment ça marche (technique)

- Site statique en HTML, CSS et JavaScript, sans dépendance ni étape de compilation.
- **Stockage des vidéos** : IndexedDB, dans le navigateur, avec une demande de stockage persistant. Les vidéos ne quittent jamais l’ordinateur.
- **Communication régie ↔ écran** : `BroadcastChannel`, dans le même navigateur sur le même ordinateur, avec un repli sur `localStorage`. L’écran envoie son état deux fois par seconde : lecture, temps, plein écran, son, images perdues, erreurs.
- **Lecture** : l’écran utilise deux lecteurs vidéo. La vidéo suivante se prépare pendant que l’autre est affichée, ce qui évite les écrans noirs au lancement.
- **Surveillance** : si la vidéo n’avance plus pendant 3 s, ou si une erreur survient, la régie affiche une alerte avec les solutions.
- **Mise en veille** : l’API Wake Lock empêche l’écran de se mettre en veille.
- Plein écran directement sur le projecteur quand Chrome le permet (API Window Management).
- **Retour écran** : l’écran envoie une vignette 320 × 180 toutes les 2 s, capturée de façon asynchrone juste après l’affichage d’une image (mesuré : aucun effet sur la fluidité, même en 4K). Pour le désactiver : ouvrir `ecran.html?sansretour`.
- `sw.js` : cache hors ligne de la régie, sans les vidéos.

### Fichiers
```
index.html          régie (admin)
ecran.html          écran public (projecteur)
css/regie.css       styles de la régie
css/ecran.css       styles de l’écran
js/shared.js        stockage des vidéos et canal de communication
js/regie.js         logique de la régie
js/ecran.js         logique de l’écran
sw.js               fonctionnement hors ligne
assets/             logo du Département et police Blogger Sans
lancer-mac.command  lancement local sur Mac
lancer-windows.bat  lancement local sur Windows
```

### Limites à connaître
- La régie et l’écran doivent être ouverts **sur le même ordinateur, dans le même navigateur, à la même adresse**.
- Les vidéos sont enregistrées **dans le navigateur de cet ordinateur** : sur un autre ordinateur, il faut les recharger.
- Utilisez Chrome ou Edge, à jour. Safari et Firefox fonctionnent, mais sans le plein écran automatique sur le second écran.
