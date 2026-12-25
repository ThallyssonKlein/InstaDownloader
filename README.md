# InstaDownloader

App React Native (sem Expo) que baixa posts, reels, carrosséis e stories do
Instagram usando a [HikerAPI](https://hiker-doc.readthedocs.io/en/latest/) e salva
na galeria, no álbum "InstaDownloader".

## Requisitos (Linux / Android)

- Node >= 22.11
- JDK 17 (`JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64`)
- Android SDK em `~/Android/Sdk` com platform 37, build-tools 37 e NDK 27.1.12297006
- `ANDROID_HOME` e `platform-tools`/`emulator` no `PATH`

## Rodando

```bash
npm install
npm start                 # Metro bundler (deixe aberto)
npm run android           # em outro terminal: compila e instala no emulador/celular
```

Emulador: `emulator -avd Pixel_6`. Celular físico: ative a depuração USB e
confira com `adb devices`.

## Chave da HikerAPI

O app não traz chave embutida. No primeiro start ele pede a chave da HikerAPI
do próprio usuário, que fica salva só no aparelho, em um arquivo no diretório
privado do app (`src/apiKey.ts`). Para trocar ou remover a chave depois, toque
no ⚙ da tela principal.

## APK

```bash
cd android && ./gradlew assembleRelease
# saída: android/app/build/outputs/apk/release/app-release.apk
```

O template assina o release com a chave de debug; para publicar na Play Store,
gere sua própria keystore: https://reactnative.dev/docs/signed-apk-android

## Estrutura

- `App.tsx`: telas (chave da API no primeiro start/configurações; link → buscar → preview → baixar)
- `src/apiKey.ts`: lê, salva e remove a chave da HikerAPI do usuário
- `src/api.ts`: cliente da HikerAPI (posts, reels, carrosséis, stories e destaques)
- `src/download.ts`: permissões, download com progresso e salvamento na galeria
- `specs/NativeMediaDownloader.ts` + `MediaDownloader*.kt`: no Android, o download
  roda no `DownloadManager` do sistema, então continua (com notificação de
  progresso) mesmo com o app fechado. No iOS a transferência segue em background,
  mas a cópia para a galeria só acontece com o app em execução
