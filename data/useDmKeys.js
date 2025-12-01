import * as SecureStore from "expo-secure-store";
import { downloadPrivateKey, uploadPrivateKey, uploadPublicKey } from "./apiManager";
import { decryptPrivateKeyAES, encryptPrivateKeyAES } from "./aesManager";
import { KEYUTIL, KJUR, b64tohex, hextob64 } from "jsrsasign";

/**
 * Generate a new RSA key pair
 */
function generateRSAKeys() {
    const keypair = KEYUTIL.generateKeypair("RSA", 1024); // algorithm RSA, 2048 bits
    const privateKeyPEM = KEYUTIL.getPEM(keypair.prvKeyObj, "PKCS1PRV"); // PEM private key
    const publicKeyPEM  = KEYUTIL.getPEM(keypair.pubKeyObj);
    console.log(publicKeyPEM);
    console.log(privateKeyPEM);
    return { privateKey: privateKeyPEM, publicKey: publicKeyPEM };
}

/**
 * Encrypt a message with recipient's public key
 */
export function encryptMessage(message, recipientPublicKeyPEM) {
    try {
       const publicKey = KEYUTIL.getKey(recipientPublicKeyPEM);
        const encrypted = KJUR.crypto.Cipher.encrypt(message, publicKey);
        return hextob64(encrypted);
    } catch (e) {
        console.error("Erreur encryption RSA :", e);
        return null;
    }
}

/**
 * Decrypt a message with own private key
 */
export async function decryptMessage(ciphertext) {
    try {
        const privateKeyPEM = await SecureStore.getItemAsync("rsa_private_key");

        if (!privateKeyPEM) {
            console.warn("Aucune clé privée RSA trouvée");
            return "";
        }

        const privateKey = KEYUTIL.getKey(privateKeyPEM);
        const ciphertextHex = b64tohex(ciphertext);
        const decrypted = KJUR.crypto.Cipher.decrypt(ciphertextHex, privateKey);
        return decrypted;
    } catch (e) {
        console.log("Erreur decrypt RSA :", e);
        return "";
    }
}

/**
 * Get or create RSA keys
 */
export async function getOrCreateKeys(userPassword, userId) {
    let privateKey = await SecureStore.getItemAsync("rsa_private_key");
    let publicKey  = await SecureStore.getItemAsync("rsa_public_key");

    console.log(publicKey);
    console.log(privateKey);

    if (!privateKey) {
        console.log("Private key not found");
        try {
            const res = await downloadPrivateKey(userId);
            if (res?.private_key) {
                privateKey = decryptPrivateKeyAES(res.private_key, userPassword);
                await SecureStore.setItemAsync("rsa_private_key", await privateKey);
                return { privateKey, publicKey: res.public_key };
            }
        } catch (e) {
            try {
                const keys = generateRSAKeys();
                console.log("We here", e);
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
    }

    return { privateKey, publicKey };
}