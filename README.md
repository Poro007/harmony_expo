# READ ME DU PROJET HARMONY MOBILE 

## OBJECTIF

Le but est de faire une version mobile de l'aplication chat Harmony connectée a la même API Laravel que la version desktop.
tout ca en utilisant Expo et React Native.

## CHOIX TECHNIQUES
- Expo
- React-Native
- JAVASCRIPT
- NodeJS
- HTML/CSS
- I18n
- expo-router (stack navigation)
- echo ## a revoir
- pusher-js ## a revoir
## PRÉREQUIS
- NodeJS
- npm ou yarn
- Un éditeur de texte (Visual Studio Code, WebStorm, etc.)
- Un terminal (Git Bash, PowerShell, cmd, wsl, etc.)
- Un accès a l'application backend (Laravel)
- Une connexion internet

## INSTALLATION ET LANCEMENT DU PROJET
1. Cloner le dépôt GitHub du projet avec la commande `git clone <https://github.com/Poro007/harmony_expo.git>`.
2. Ouvrir le terminal et naviguer jusqu'au répertoire du projet.
3. Installer les dépendances du projet en utilisant la commande `npm install`.
4. Installer les bonne versions des packages si besoin avec `npx expo insall`.
5. Configurer l'application backend (Laravel) en suivant les instructions dans son README.
6. dans le fichier apiManager.js, changer l'url de base pour qu'elle pointe vers l'adresse de votre serveur backend. (utiliser l'adresse IP locale si vous testez en local)
7. Démarrer l'application en utilisant la commande `npx expo start`.
8. Scanner le QR code avec l'application Expo Go sur votre appareil mobile pour lancer l'application.

## BUILD
Sera effectué pour le prochain contrôle. (ou a un moment donné avant la fin du cours)

## TEST
Les tests sont fait manuellement en utilisant l'application sur un appareil mobile.
changer de compte permet de voir qu'il y a bien une persistance des données.
enelver la connexion internet permet de tester la detection reseau. etc.

## LIMITATIONS ET AMÉLIORATIONS FUTURES
- l'application pourrais ¸etre plus belle, mais elle répond aux besoins de base.
- limiter dans ca sécurité par rapport a la version desktop.
- il n'y a pas de build pour le moment.
- 
### Améliorations Futures
- apparence de l'application pourrait être améliorée avec plus de css, d'animation, etc. (maybe)
- Les builds doivent être faits.

#### Auteurs
- Eddi Rousseau
- Alex Heroux
- Maxime Nobert
- Tommy Desjardins

