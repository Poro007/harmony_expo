import * as SecureStore from "expo-secure-store";
import {RSA} from 'react-native-rsa-turbo';
import {downloadPrivateKey, uploadPrivateKey, uploadPublicKey} from "./apiManager";
import {decryptPrivateKeyAES, encryptPrivateKeyAES} from "./aesManager";

export async function getOrCreateKeys(userPassword, userId) {
    let privateKey = await SecureStore.getItemAsync("rsa_private_key");
    let publicKey  = await SecureStore.getItemAsync("rsa_public_key");

    if (!privateKey) {
        const res = await downloadPrivateKey(userId);
        if (res?.private_key) {
            privateKey = decryptPrivateKeyAES(res.private_key, userPassword);
            await SecureStore.setItemAsync("rsa_private_key", privateKey);
            return { privateKey, publicKey: res.public_key };
        }
    }

    if (!privateKey || !publicKey) {
        try {
            const keys = await RSA.generateKeys(2048);

            const encryptedPrivateKey = encryptPrivateKeyAES(keys.privateKey, userPassword);

            await uploadPublicKey(userId, keys.publicKey);
            await uploadPrivateKey(userId, encryptedPrivateKey);

            await SecureStore.setItemAsync("rsa_private_key", keys.privateKey);
            await SecureStore.setItemAsync("rsa_public_key", keys.publicKey);

            console.log("Nouvelle paire RSA générée");

            privateKey = keys.privateKey;
            publicKey  = keys.publicKey;

        } catch (err) {
            console.error("Erreur génération RSA :", err);
        }
    }

    return { privateKey, publicKey };
}

export async function encryptMessage(message, recipientPublicKey) {
    try {
        return await RSA.encrypt(message, recipientPublicKey);
    } catch (e) {
        console.error("Erreur encryption RSA :", e);
        return null;
    }
}

export async function decryptMessage(ciphertext) {
    try {
        const privateKey = await SecureStore.getItemAsync("rsa_private_key");

        if (!privateKey) {
            console.warn("Aucune clé privée RSA trouvée");
            return "";
        }

        return await RSA.decrypt(ciphertext, privateKey);
    } catch (e) {
        console.log("Erreur decrypt RSA :", e);
        return "";
    }
}