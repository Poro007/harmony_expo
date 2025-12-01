import Aes from 'react-native-aes-crypto';

export async function deriveAesKey(password) {
    return await Aes.pbkdf2(password, "128 / 8", 100000, 256, 'sha256');
}

export async function encryptPrivateKeyAES(privateKey, password) {
    const key = await deriveAesKey(password);
    const iv = await Aes.randomKey(16);

    const encrypted = await Aes.encrypt(privateKey, key, iv, 'aes-256-cbc');

    return {
        encryptedKey: encrypted,
        iv: iv
    };
}

export async function decryptPrivateKeyAES(encryptedPrivateKey, password, iv) {
    const key = await deriveAesKey(password);

    try {
        return await Aes.decrypt(encryptedPrivateKey, key, iv, 'aes-256-cbc');
    } catch (e) {
        throw new Error("Mot de passe invalide");
    }
}