import CryptoJS from "crypto-js";

export function deriveAesKey(password) {
    return CryptoJS.PBKDF2(password, "", {
        keySize: 256 / 32,
        iterations: 100000,
    }).toString();
}

export function encryptPrivateKeyAES(privateKey, password) {
    const key = deriveAesKey(password);

    const encrypted = CryptoJS.AES.encrypt(privateKey, key).toString();

    return {
        encryptedKey: encrypted,
    };
}

export function decryptPrivateKeyAES(encryptedPrivateKey, password) {
    const key = deriveAesKey(password);

    const decrypted = CryptoJS.AES.decrypt(encryptedPrivateKey, key)
        .toString(CryptoJS.enc.Utf8);

    if (!decrypted) throw new Error("Mot de passe invalide");

    return decrypted;
}
