import React, {useState, useEffect, useRef} from 'react';
import {View, Text, TouchableOpacity, TextInput, StyleSheet, FlatList, Alert, useColorScheme} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import * as SecureStore from 'expo-secure-store';
import {
    getUserSalons,
    createSalon,
    getSalonMessages,
    sendSalonMessage,
    getSalonsPublicsNotMember,
    addMemberToSalon,
    removeMemberFromSalon
} from '@/data/apiManager';

export default function SalonsScreen() {
    const {t} = useTranslation();
    const [salons, setSalons] = useState([]);
    const [selectedSalon, setSelectedSalon] = useState(null);
    const [showSidebar, setShowSidebar] = useState(true);
    const [message, setMessage] = useState('');
    const [messages, setMessages] = useState([]);
    const listRef = useRef(null);
    const [publicSalons, setPublicSalons] = useState([]);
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
        if (userId) {
            fetchSalons();
            fetchPublicSalons();
        }
    }, [userId]);


    const fetchSalons = async () => {
        try {
            // Récupérer l'ID utilisateur depuis le stockage sécurisé
            const data = await getUserSalons(userId);
            setSalons(data.data || data);
        } catch (e) {
            Alert.alert(t('erreur'), e.message);
        }
    };

    const fetchPublicSalons = async () => {
        try {

            const data = await getSalonsPublicsNotMember(userId);
            setPublicSalons(data.data || data);
        } catch (e) {
            Alert.alert(t('erreur'), e.message);
        }

    }

    const handleSelectSalon = async (salon) => {
        setSelectedSalon(salon);
        setShowSidebar(false);
        try {
            const data = await getSalonMessages(salon.id);
            setMessages(data.data || data);
        } catch (e) {
            Alert.alert(t('erreur'), e.message);
        }
    };

    const handleSelectPublicSalon = async (salon) => {
        Alert.alert(
            t('confirmation'),
            t('voulezVousRejoindre', {salon: salon.name}),
            [
                {
                    text: t('non'),
                    style: 'cancel',
                },
                {
                    text: t('oui'),
                    onPress: async () => {
                        try {
                            await addMemberToSalon(salon.id, userId);
                            fetchSalons();
                            fetchPublicSalons();
                            Alert.alert(t('succes'), t('vousAvezRejoint', {salon: salon.name}));
                        } catch (e) {
                            Alert.alert(t('erreur'), e.message);
                        }
                    },
                },
            ]
        );
    };

    const handleLeave = async (salon) => {
        Alert.alert(
            t('confirmation'),
            t('voulezVousQuitter', {salon: salon.name}),
            [
                {
                    text: t('non'),
                    style: 'cancel',
                },
                {
                    text: t('oui'),
                    onPress: async () => {
                        try {
                            await removeMemberFromSalon(salon.id, userId);
                            fetchSalons();
                            fetchPublicSalons();
                            Alert.alert(t('succes'), t('vousAvezQuitte', {salon: salon.name}));
                            setSelectedSalon(null);
                        } catch (e) {
                            Alert.alert(t('erreur'), e.message);
                        }
                    },
                },
            ]
        );
    };

    const handleSendMessage = async () => {
        if (!selectedSalon || !message.trim()) return;
        try {
            await sendSalonMessage(selectedSalon.id, message);
            setMessage('');
            const data = await getSalonMessages(selectedSalon.id);
            setMessages(data.data || data);
            listRef.current?.scrollToEnd({animated: true});
        } catch (e) {
            Alert.alert(t('erreur'), e.message);
        }
    };

    const popUpConfirmSalonName = () => {
        console.log('popUpConfirmSalonName called');
        Alert.prompt(
            t('nomSalon'),
            t('entrerNomSalon'),
            [
                { text: t('annuler'), style: 'cancel' },
                {
                    text: t('confirmer'),
                    onPress: (name) => {
                        if (name && name.trim()) {
                            handleAddSalon(name.trim());
                        } else {
                            Alert.alert(t('erreur'), t('nomInvalide'));
                        }
                    },
                },
            ]
        )
    }

    //TODO : ajouter POP up de confirmation POUR NOMMER LE SALON avant de creer un salon
    const handleAddSalon = async (name) => {
        console.log(name);
        try {
            await createSalon(name);
            fetchSalons();
        } catch (e) {
            Alert.alert(t('erreur'), e.message);
        }
    };

    const colorScheme = useColorScheme();
    const themeColors = colorScheme === 'dark' ? {background: '#111', text: '#fff'} : {background: '#fff', text: '#000'};


    return (
        <SafeAreaView style={{flex: 1, backgroundColor: themeColors.background}}>
            <View style={[styles.container, {backgroundColor: themeColors.background}]}>
                {showSidebar && (
                    <View style={[styles.sidebar, {backgroundColor: themeColors.background}]}>
                        <Text style={[styles.sidebarTitle, {color: themeColors.text}]}>{t('salons')}</Text>

                        <FlatList
                            data={salons}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => (
                                <TouchableOpacity onPress={() => handleSelectSalon(item)}>
                                    <Text style={[styles.salonItem,{color: themeColors.text}]}>{item.name}</Text>
                                </TouchableOpacity>
                            )}
                        />

                        <Text style={[styles.sidebarTitle, {color: themeColors.text}]}>{t('salonsPublics')}</Text>
                        <FlatList
                            data={publicSalons}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => (
                                <TouchableOpacity onPress={() => handleSelectPublicSalon(item)}>
                                    <Text style={[styles.salonItem , {color: themeColors.text}]}>{item.name}</Text>
                                </TouchableOpacity>
                            )}
                        />

                        <TouchableOpacity style={styles.addButton} onPress={popUpConfirmSalonName}>
                            <Text style={{color: 'white'}}>{t('ajouter')}</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {selectedSalon ? (
                    <View style={[styles.chatContainer, {backgroundColor: themeColors.background}]}>
                        <View style={[styles.chatHeader, {backgroundColor: themeColors.background}]}>
                            <TouchableOpacity onPress={() => setShowSidebar(true)}>
                                <Text style={[styles.backButton, {color: themeColors.text}]}>{t('retour')}</Text>
                            </TouchableOpacity>
                            <Text style={[styles.chatTitle, {color: themeColors.text}]}>{selectedSalon.name}</Text>

                            <TouchableOpacity
                                style={{
                                    backgroundColor: 'red',
                                    padding: 10,
                                    borderRadius: 8,
                                    alignItems: 'center',
                                    marginTop: 10
                                }}
                                onPress={() => handleLeave(selectedSalon)}
                            >
                                <Text style={{color: 'white', fontWeight: 'bold'}}>{t('leave')}</Text>
                            </TouchableOpacity>
                        </View>

                        <FlatList
                            ref={listRef}
                            style={styles.chatMessages}
                            data={messages}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => <Text style={{color:themeColors.text}}>{item.content}</Text>}
                            onContentSizeChange={() => listRef.current?.scrollToEnd({animated: true})}
                        />

                        <View style={[styles.messageInputContainer, {backgroundColor: themeColors.background}]}>
                            <TextInput
                                style={styles.messageInput}
                                placeholder={t('ecrire')}
                                placeholderTextColor="#888"
                                value={message}
                                onChangeText={setMessage}
                            />
                            <TouchableOpacity style={styles.sendButton} onPress={handleSendMessage}>
                                <Text style={{color: 'white'}}>{t('envoyer')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : (
                    <TouchableOpacity onPress={() => setShowSidebar(true)}>
                        <Text style={[styles.backButton, {color:'blue'}]}>{t('retour')}</Text>
                    </TouchableOpacity>
                )}
            </View>
        </SafeAreaView>
    );

}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'row'
    },
    sidebar: {
        width: 200,
        backgroundColor: '#1E1E1E',
        padding: 10
    },
    sidebarTitle: {
        color: 'white',
        fontSize: 18,
        marginBottom: 10
    },
    salonItem: {
        color: '#fff',
        paddingVertical: 8
    },
    addButton: {
        marginTop: 10,
        padding: 10,
        backgroundColor: '#007AFF',
        borderRadius: 8,
        alignItems: 'center'
    },
    chatContainer: {
        flex: 1,
        backgroundColor: '#f5f5f5'
    },
    chatHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        backgroundColor: '#eee'
    },
    backButton: {
        fontSize: 20,
        marginRight: 10
    },
    chatTitle: {
        fontSize: 18,
        fontWeight: 'bold'
    },
    chatMessages: {
        flex: 1,
        padding: 10
    },
    messageInputContainer: {
        flexDirection: 'row',
        padding: 10,
        backgroundColor: '#fff'
    },
    messageInput: {
        flex: 1,
        borderColor: '#ccc',
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 10,
        color: '#000'
    },
    sendButton: {
        marginLeft: 10,
        paddingHorizontal: 15,
        backgroundColor: '#007AFF',
        borderRadius: 8,
        justifyContent: 'center'
    },
});
