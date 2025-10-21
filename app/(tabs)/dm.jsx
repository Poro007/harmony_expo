import React, { useEffect, useState, useRef } from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet, FlatList, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from 'react-native';
import { Colors } from '../../constants/theme';
import { getDmUsers, getDmMessages, sendDmMessage, createDm } from '@/data/apiManager';

export default function DmPage({ currentUserId }) {
    const { t } = useTranslation();
    const [dmUsers, setDmUsers] = useState([]);
    const [selectedDm, setSelectedDm] = useState(null);
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const listRef = useRef(null);
    const colorScheme = useColorScheme();
    const themeColors = Colors[colorScheme ?? 'light'];


    useEffect(() => {
        fetchDmUsers();
    }, []);

    const fetchDmUsers = async () => {
        try {
            const users = await getDmUsers(currentUserId);
            setDmUsers(users);
        } catch (e) {
            console.error(t('errDm'), e);
            Alert.alert(t('erreur'), e.message || t('errDm'));
        }
    };

    const handleSelectDmWithUser = async (otherUserId) => {
        try {
            const dm = await createDm({ user_id1: currentUserId, user_id2: otherUserId });
            setSelectedDm(dm);

            const msgs = await getDmMessages(dm.id);
            setMessages(msgs);

            setSidebarOpen(false);
            setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
        } catch (e) {
            console.error(t('errChargMessages'), e);
            Alert.alert(t('erreur'), e.message || t('errChargMessages'));
        }
    };

    const handleSendMessage = async () => {
        if (!selectedDm || !newMessage.trim()) return;
        try {
            const sentMessage = await sendDmMessage(selectedDm.id, newMessage, currentUserId);
            setMessages(prev => [...prev, sentMessage]);
            setNewMessage('');
            setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
        } catch (e) {
            console.error(t('errEnvMessage'), e);
            Alert.alert(t('erreur'), e.message || t('errEnvMessage'));
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: themeColors.background }}>
            <View style={[styles.container, {backgroundColor: themeColors.background}]}>
                {sidebarOpen && (
                    <View style={[styles.sidebar, {backgroundColor: themeColors.background}]}>
                        <Text style={[styles.sidebarTitle, {color: themeColors.text}]}>{t('dm')}</Text>
                        <FlatList
                            data={dmUsers}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={styles.dmItem}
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
                            <Text style={[styles.backButton,{color: themeColors.text}]}>{t('retour')}</Text>
                        </TouchableOpacity>
                    )}

                    {selectedDm ? (
                        <>
                            <FlatList
                                ref={listRef}
                                data={messages}
                                keyExtractor={(item) => item.id.toString()}
                                contentContainerStyle={styles.messagesList}
                                renderItem={({ item }) => (
                                    <Text style={[styles.message, {color: themeColors.text}]}>{item.contenu}</Text>
                                )}
                                onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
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

const styles = StyleSheet.create({
    container: { flex: 1, flexDirection: 'row', backgroundColor: '#111' },
    sidebar: { width: 250, backgroundColor: '#222', padding: 10 },
    sidebarTitle: { fontSize: 18, color: 'white', marginBottom: 10 },
    dmItem: { padding: 10, borderRadius: 8, marginBottom: 5, backgroundColor: '#333' },
    dmText: { color: 'white', fontSize: 16 },
    chatContainer: { flex: 1, backgroundColor: '#111', padding: 10 },
    backButton: { color: 'white', marginBottom: 10, marginTop: 10 },
    messagesList: { flexGrow: 1 },
    message: { color: 'white', paddingVertical: 5 },
    inputContainer: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#333', paddingTop: 10, alignItems: 'center' },
    input: { flex: 1, backgroundColor: '#222', color: 'white', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 },
    sendButton: { marginLeft: 10, backgroundColor: '#4A90E2', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8 },
    sendButtonText: { color: 'white', fontWeight: 'bold' },
    emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    emptyText: { color: '#666', fontSize: 16 },
});
