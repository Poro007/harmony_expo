import forge from 'node-forge';
import {getPrivateKey, getPublicKey} from "./apiManager";
import * as SecureStore from "expo-secure-store";

export async function getKeys(userId, passwordUser) {
    const publicKeyResponse = await getPublicKey(userId);
    const publicKeyPem = publicKeyResponse.data.public_key;

    await SecureStore.setItemAsync("myPublicKey", publicKeyPem);

    const privateKeyResponse = await getPrivateKey(userId);
    const encryptedPrivateKeyPem = privateKeyResponse.data.private_key;

    const privateKeyObj = forge.pki.decryptRsaPrivateKey(
        encryptedPrivateKeyPem,
        passwordUser
    );

    if (!privateKeyObj) {
        throw new Error('Mot de passe invalide ou clé privée illisible');
    }

    const privateKeyPem = forge.pki.privateKeyToPem(privateKeyObj);

    await SecureStore.setItemAsync("myPrivateKey", privateKeyPem);

    return { publicKeyPem, privateKeyPem };
}
