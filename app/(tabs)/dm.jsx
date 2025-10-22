import React, {useEffect, useState, useRef} from 'react';
import {View, Text, TouchableOpacity, TextInput, StyleSheet, FlatList, Alert} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {useColorScheme} from 'react-native';
import {Colors} from '../../constants/theme';
import {getDmUsers, getDmMessages, sendDmMessage, createDm, getDmEntreUsers} from '@/data/apiManager';
import * as SecureStore from "expo-secure-store";
import * as Notifications from "expo-notifications";
import * as Device from "expo-device";

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,   // <-- permet le popup
        shouldPlaySound: false,
        shouldSetBadge: false,
    }),
});

export default function DmPage({currentUserId}) {
    const {t} = useTranslation();
    const [dmUsers, setDmUsers] = useState([]);
    const [selectedDm, setSelectedDm] = useState(null);
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const listRef = useRef(null);
    const colorScheme = useColorScheme();
    const themeColors = Colors[colorScheme ?? 'light'];
    const [userId, setUserId] = useState(null);


    useEffect(() => {
        const fetchUserId = async () => {
            try {
                const id = await SecureStore.getItemAsync('userId');
                setUserId(id); // Stocke l'userId dans l'état
            } catch (error) {
                console.error('Error fetching userId:', error);
            }
        };

        fetchUserId();
    }, []);

    useEffect(() => {
        if (userId)
            fetchDmUsers();
    }, [userId]);

    const fetchDmUsers = async () => {
        try {
            const users = await getDmUsers(userId);
            setDmUsers(users.data);
        } catch (e) {
            console.error(t('errDm'), e);
            Alert.alert(t('erreur'), e.message || t('errDm'));
        }
    };

    useEffect(() => {
        registerForNotifications();
    }, []);

    // TODO APPELE AVEC await handleNotif() quand on recevra un message
    //  et changer le title et body par les bonnes valeurs
    const handleNotif = async (title = "Nouveau message", body = "Le message recu") => {

        const userGetNotif = await SecureStore.getItemAsync('userId');

        if (userGetNotif !== 'true') {
            await Notifications.scheduleNotificationAsync({
                content: {
                    title, body
                },
                trigger: null,
            });
        }
    };

    const handleSelectDmWithUser = async (otherUserId) => {
        setSelectedDm(otherUserId);
        setSidebarOpen(false);
        try {
            const dm = await getDmEntreUsers(userId, otherUserId);
            let dmId = dm.data.id;
            console.log("DM ID entre users:", dmId);
            if (!dmId) {
                const newDm = await createDm([userId, otherUserId]);
                dmId = newDm.data.id;
                console.log("Nouveau DM créé avec ID:", dmId);
            }
            const data = await getDmMessages(dmId);
            setMessages(data.data || data);
            console.log("Messages récupérés pour le DM ID", dmId, ":", data);
        } catch (e) {
            console.error(t('errRecupMessages'), e);
            Alert.alert(t('erreur'), e.message || t('errRecupMessages'));
        }
    };

    const handleSendMessage = async () => {
        if (!selectedDm || !newMessage.trim()) return;
        try {
            const sentMessage = await sendDmMessage(selectedDm.id, newMessage, currentUserId);
            setMessages(prev => [...prev, sentMessage]);
            setNewMessage('');
            setTimeout(() => listRef.current?.scrollToEnd({animated: true}), 100);
        } catch (e) {
            console.error(t('errEnvMessage'), e);
            Alert.alert(t('erreur'), e.message || t('errEnvMessage'));
        }
    };

    return (
        <SafeAreaView style={{flex: 1, backgroundColor: themeColors.background}}>
            <View style={[styles.container, {backgroundColor: themeColors.background}]}>
                {sidebarOpen && (
                    <View style={[styles.sidebar, {backgroundColor: themeColors.background}]}>
                        <Text style={[styles.sidebarTitle, {color: themeColors.text}]}>{t('dm')}</Text>
                        <FlatList
                            data={dmUsers}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => (
                                <TouchableOpacity
                                    style={[styles.dmItem, {backgroundColor: themeColors.background}]}
                                    onPress={() => handleSelectDmWithUser(item.id)}
                                >
                                    <Text style={[styles.dmText, {color: themeColors.text}]}>{item.name}</Text>
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                )}

                <View style={[styles.chatContainer, {backgroundColor: themeColors.background}]}>
                    {!sidebarOpen && (
                        <TouchableOpacity
                            onPress={() => {
                                setSidebarOpen(true);
                                setSelectedDm(null);
                                setMessages([]);
                            }}
                        >
                            <Text style={[styles.backButton, {color: themeColors.text}]}>{t('retour')}</Text>
                        </TouchableOpacity>
                    )}

                    {selectedDm ? (
                        <>
                            <FlatList
                                ref={listRef}
                                data={messages}
                                keyExtractor={(item) => item.id.toString()}
                                contentContainerStyle={styles.messagesList}
                                renderItem={({item}) => (
                                    <Text style={[styles.message, {color: themeColors.text}]}>{item.contenu}</Text>
                                )}
                                onContentSizeChange={() => listRef.current?.scrollToEnd({animated: true})}
                            />
                            <View style={[styles.inputContainer, {backgroundColor: themeColors.background}]}>
                                <TextInput
                                    style={styles.input}
                                    placeholder={`${t('messA')} ${selectedDm.name || ''}`}
                                    placeholderTextColor="#888"
                                    value={newMessage}
                                    onChangeText={setNewMessage}
                                />
                                <TouchableOpacity onPress={handleSendMessage} style={styles.sendButton}>
                                    <Text style={styles.sendButtonText}>{t('envoyer')}</Text>
                                </TouchableOpacity>
                            </View>
                        </>
                    ) : (
                        <View style={styles.emptyContainer}>
                            <Text style={styles.emptyText}>{t('selectionnez')}</Text>
                        </View>
                    )}
                </View>
            </View>
        </SafeAreaView>
    );
}

async function registerForNotifications() {
    if (!Device.isDevice) {
        Alert.alert('Les notifications nécessitent un appareil physique!');
        return;
    }

    const {status: existingStatus} = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
        const {status} = await Notifications.requestPermissionsAsync();
        finalStatus = status;
    }

    if (finalStatus !== 'granted') {
        Alert.alert('Permission refusée pour les notifications !');
    }
}

const styles = StyleSheet.create({
    container: {flex: 1, flexDirection: 'row', backgroundColor: '#111'},
    sidebar: {width: 250, backgroundColor: '#222', padding: 10},
    sidebarTitle: {fontSize: 18, color: 'white', marginBottom: 10},
    dmItem: {padding: 10, borderRadius: 8, marginBottom: 5, backgroundColor: '#333'},
    dmText: {color: 'white', fontSize: 16},
    chatContainer: {flex: 1, backgroundColor: '#111', padding: 10},
    backButton: {color: 'white', marginBottom: 10, marginTop: 10},
    messagesList: {flexGrow: 1},
    message: {color: 'white', paddingVertical: 5},
    inputContainer: {
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: '#333',
        paddingTop: 10,
        alignItems: 'center'
    },
    input: {
        flex: 1,
        backgroundColor: '#222',
        color: 'white',
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 8
    },
    sendButton: {
        marginLeft: 10,
        backgroundColor: '#4A90E2',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 8
    },
    sendButtonText: {color: 'white', fontWeight: 'bold'},
    emptyContainer: {flex: 1, justifyContent: 'center', alignItems: 'center'},
    emptyText: {color: '#666', fontSize: 16},
});
