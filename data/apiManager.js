import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';

//REMPLACER IP PAR IP LOCAL (LOCALHOST NE FONCTIONNE PAS)
const API_URL = 'http://10.0.0.221:8000/api';

async function request(endpoint, options = {}) {
    const token = await SecureStore.getItemAsync('authToken');

    const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
    };

    const finalOptions = {
        ...options,
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
    };

    const response = await fetch(`${API_URL}${endpoint}`, finalOptions);

    let data;
    try {
        data = await response.json();
    } catch {
        data = {};
    }

    if (!response.ok) {
        if (response.status === 401) {
            await SecureStore.deleteItemAsync('authToken');
            router.replace('/auth');
        }
        const error = new Error(data.message || 'Erreur API');
        error.status = response.status;
        throw error;
    }

    return data;
}

export async function login(name, password) {
    const response = await request('/user/token', {
        method: 'POST',
        body: { name, password },
    });
    await SecureStore.setItemAsync('authToken', response.token);
    return response;
}

export async function logout() {
    try {
        await request('/logout', { method: 'POST' });
    } catch (err) {
        console.warn('Erreur de déconnexion:', err.message);
    }
    await SecureStore.deleteItemAsync('authToken');
    router.replace('/auth');
}

export async function getSalons() {
    return request('/salons/', { method: 'GET' });
}

export async function createSalon(name) {
    return request('/salons', {
        method: 'POST',
        body: { name },
    });
}

export async function getSalonMessages(salonId) {
    return request(`/messages?salon_id=${salonId}`, { method: 'GET' });
}

export async function sendSalonMessage(salonId, content) {
    return request('/messages', {
        method: 'POST',
        body: { salon_id: salonId, content },
    });
}

export async function getSalonMembers(salonId) {
    return request(`/salons_members/${salonId}/members`, { method: 'GET' });
}

export async function getUserSalons(userId) {
    return request(`/salons_members/${userId}/salons`, { method: 'GET' });
}

export async function getNotMembers(salonId) {
    return request(`/salons_members/${salonId}/notmembers`, { method: 'GET' });
}

export async function addMemberToSalon(userId, salonId) {
    return request(`/salons_members/salons/members`, {
        method: 'POST',
        body: { user_id: userId, salon_id: salonId },
    });
}

export async function removeMemberFromSalon(salonId, userId) {
    return request(`/salons_members/${salonId}/members/${userId}`, { method: 'DELETE' });
}

export async function getDmUsers(userId) {
    return request(`/dms/user/${userId}/other`, { method: 'GET' });
}

export async function createDm({ user_id1, user_id2 }) {
    return request('/dms', {
        method: 'POST',
        body: { user_id1, user_id2 },
    });
}

export async function getDmMessages(dmId) {
    return request(`/messages/${dmId}/message`, { method: 'GET' });
}

export async function sendDmMessage(dmId, content, userId) {
    return request('/messages', {
        method: 'POST',
        body: {
            dm_id: dmId,
            user_id: userId,
            channel_id: dmId,
            contenu: content
        },
    });
}

/**
 * retourne les salons publics dont l'utilisateur n'est pas membre
 * @param userId - id de l'utilisateur
 * @returns {Promise<{}>}
 */
export function getSalonsPublicsNotMember(userId) {
    return request(`/salons_members/public/notMembers/${userId}`, { method: 'GET' });
}

export async function getUsers() {
    return request('/user', { method: 'GET' });
}

export async function getMessages() {
    return request('/messages', { method: 'GET' });
}

export async function deleteUser(userId) {
    try {
        const res = await request(`/user/${userId}`, { method: 'DELETE' });
        console.log('DELETE USER RESPONSE:', res);
        return res;
    } catch (e) {
        console.error('DELETE USER ERROR:', e.status, e.message);
        throw e;
    }
}

export async function deleteSalon(salonId) {
    return request(`/salons/${salonId}`, { method: 'DELETE' });
}

export async function deleteMessage(messageId) {
    return request(`/messages/${messageId}`, { method: 'DELETE' });
}

export async function changeSalonsStatus(salonId, isPrivate) {
    return request(`/salons/${salonId}`, {
        method: 'PATCH',
        body: {
            is_private: isPrivate ? 0 : 1
        },
    });
}
/**
 * Met à jour la langue de l'utilisateur
 * @param userId - id de l'utilisateur
 * @param thisLang - langue à définir
 * @returns {Promise<{}>}
 */
export async function setLang(userId, thisLang) {
    return request(`/user/${userId}`, {
        method: 'PATCH',
        body: { language: thisLang },
    });
}

export async function setTheme(userId, isLight) {
    return request(`/user/${userId}`, {
        method: 'PATCH',
        body: { light_mode: isLight},
    });
}

export async function getDmEntreUsers(userId1, userId2) {
    return request(`/dms/entre/${userId1}/${userId2}`, { method: 'GET' });
}

/**
 * Met à jour les notifications de l'utilisateur
 * @param userId - id de l'utilisateur
 * @param notifications - notifications, bool pour activer ou désactiver les notifications
 * @returns {Promise<{}>}
 */
export async function setNotifications(userId, notifications) {

    return request(`/user/${userId}`, {
        method: 'PATCH',
        body: { get_notifications: notifications},
    });
}

/**
 * Creer un message.
 * @param message
 * @returns {Promise<{}>}
 */
export async function createMessage(message) {
    return request(`/messages`, {
        method: 'POST', body: message});
}

/**
 * retourne les dms selon le id du user
 * @param userId
 * @returns {Promise<{}>}
 */
export async function getDmsById(userId) {
    return request(`/dms/user/${userId}`, {
        method: "GET"});
}

/**
 * retourne les dms selon le id du user
 * @param userId
 * @returns {Promise<{}>}
 */
export async function getOtherUserByDmId(userId) {
    return request(`/dms/user/${userId}/other`, {
        method: "GET"});
}

/**
 * retourne les dms selon le id du user
 * @param dmId
 * @returns {Promise<{}>}
 */
export async function getMessageByDmId(dmId) {
    return request(`/messages/${dmId}/message`, {
        method: "GET"});
}

export async function getUserBySalonId(salonId) {
    return request(`/salons_members/${salonId}/members`, {
        method: "GET"});
}

/**
 * retourne les messages selon le id du salon
 * @param salonId
 * @returns {Promise<{}>}
 */
export async function getMessageBySalonId(salonId) {
    return request(`/messages/${salonId}/salon/message`, {
        method: "GET"});
}

/**
 * get les membres d'un salon
 * @param salonId
 * @returns {Promise<{}>}
 */
export function getNonMembersBySalon(salonId) {
    return request(`/salons_members/${salonId}/notmembers`,{
        method: "GET"});
}