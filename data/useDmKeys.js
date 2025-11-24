import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import CryptoJS from 'crypto-js';

export async function getOrCreateDmKey(dmId) {
    const storageKey = 'dmKey_' + dmId;
    let key = await SecureStore.getItemAsync(storageKey);

    if (!key) {
        try {
            // Generate 16 bytes using Expo Crypto
            const randomBytes = await Crypto.getRandomBytesAsync(16);

            // Convert Uint8Array → CryptoJS Hex
            key = CryptoJS.enc.Hex.stringify(
                CryptoJS.lib.WordArray.create(randomBytes)
            );

            await SecureStore.setItemAsync(storageKey, key);
            console.log("Nouvelle clé DM créée :", key);

        } catch (error) {
            console.error("Erreur génération DM key :", error);
        }
    }

    return key;
}

export async function encryptMessage(message, hexKey) {
    try {
        const key = CryptoJS.enc.Hex.parse(hexKey);

        const ivBytes = await Crypto.getRandomBytesAsync(16);
        let ivHex = "";
        ivBytes.forEach(b => {
            ivHex += ("0" + b.toString(16)).slice(-2);
        });
        const iv = CryptoJS.enc.Hex.parse(ivHex);

        const encrypted = CryptoJS.AES.encrypt(message, key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        }).toString();

        return ivHex + ":" + encrypted;
    } catch (e) {
        console.error("Error during encryption:", e);
        return null;
    }
}

export function decryptMessage(ciphertext, hexKey) {
    try {
        const [ivHex, encrypted] = ciphertext.split(":");

        const key = CryptoJS.enc.Hex.parse(hexKey);
        const iv = CryptoJS.enc.Hex.parse(ivHex);

        const decrypted = CryptoJS.AES.decrypt(encrypted, key, {
            iv,
            mode: CryptoJS.mode.CBC,
            padding: CryptoJS.pad.Pkcs7,
        });

        return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (e) {
        console.log("Error decrypt:", e);
        return "";
    }
}
