import * as SecureStore from 'expo-secure-store';
import { CryptoJS } from 'crypto-js';

export async function getOrCreateDmKey(dmId) {
    let key = await SecureStore.getItemAsync('dmKey_' + dmId);
    if (!key) {
        key = CryptoJS.lib.WordArray.random(16).toString();
        await SecureStore.setItemAsync('dmKey_' + dmId, key);
    }
    return key;
}

export function encryptMessage(message, key) {
    return CryptoJS.AES.encrypt(message, key).toString();
}

export function decryptMessage(ciphertext, key) {
    try {
        const bytes = CryptoJS.AES.decrypt(ciphertext, key);
        return bytes.toString(CryptoJS.enc.Utf8);
    } catch {
        return '';
    }
}
