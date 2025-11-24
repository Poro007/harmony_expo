import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import CryptoJS from 'crypto-js';

export async function getOrCreateSalonKey(salonId) {
    const storageKey = `salonKey_${salonId}`;
    let key = await SecureStore.getItemAsync(storageKey);

    if (!key) {
        try {
            const randomBytes = await Crypto.getRandomBytesAsync(16);
            key = CryptoJS.enc.Hex.stringify(CryptoJS.lib.WordArray.create(randomBytes));
            await SecureStore.setItemAsync(storageKey, key);
            console.log("[SalonKey] Nouvelle clé générée:", key);
        } catch (err) {
            console.error("[SalonKey] Erreur génération clé:", err);
        }
    }

    return key;
}

export async function encryptSalonMessage(message, hexKey) {
    try {
        const key = CryptoJS.enc.Hex.parse(hexKey);

        const ivBytes = await Crypto.getRandomBytesAsync(16);
        let ivHex = '';
        ivBytes.forEach(b => { ivHex += ('0' + b.toString(16)).slice(-2); });
        const iv = CryptoJS.enc.Hex.parse(ivHex);

        const encrypted = CryptoJS.AES.encrypt(message, key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        }).toString();

        return `${ivHex}:${encrypted}`;
    } catch (err) {
        console.error("[encryptSalonMessage] Erreur:", err);
        return null;
    }
}

export function decryptSalonMessage(ciphertext, hexKey) {
    try {
        const [ivHex, encrypted] = ciphertext.split(':');
        const key = CryptoJS.enc.Hex.parse(hexKey);
        const iv = CryptoJS.enc.Hex.parse(ivHex);

        const decrypted = CryptoJS.AES.decrypt(encrypted, key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        });

        return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (err) {
        console.error("[decryptSalonMessage] Erreur:", err);
        return '';
    }
}