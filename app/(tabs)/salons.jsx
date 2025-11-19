import React, {
    useState,
    useEffect,
    useRef,
    useMemo,
    useContext,
    useCallback,
} from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    TextInput,
    StyleSheet,
    FlatList,
    Alert,
    useColorScheme,
    Modal,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import * as SecureStore from 'expo-secure-store';
import {
    getUserSalons,
    createSalon,
    getSalonsPublicsNotMember,
    addMemberToSalon,
    removeMemberFromSalon,
    getUserBySalonId,
    sendTyping,
    createMessage,
    getMessageBySalonId,
    updatePresence,
} from '../../data/apiManager';
import {useChannel} from '../../data/useDmChannel';
import {ConnectionContext} from '../context/ConnectionContext';

/* ---------------------- HELPERS ---------------------- */

const toArray = (x) =>
    Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : [];

/* ---------------------- CUSTOM HOOKS ---------------------- */

// Charge userId depuis SecureStore
function useSecureUserId(setUserId) {
    useEffect(() => {
        const fetchUserId = async () => {
            try {
                const id = await SecureStore.getItemAsync('userId');
                setUserId(id);
            } catch (error) {
                console.error('Error fetching userId:', error);
            }
        };

        fetchUserId();
    }, [setUserId]);
}

// Charge les salons de l'utilisateur
function useFetchSalons(userId, t, setSalons) {
    const fetchSalons = useCallback(async () => {
        if (!userId) return;
        try {
            const data = await getUserSalons(userId);
            setSalons(data.data || data);
        } catch (e) {
            Alert.alert(t('erreur'), e?.message || String(e));
        }
    }, [userId, t, setSalons]);

    useEffect(() => {
        fetchSalons();
    }, [fetchSalons]);

    return fetchSalons;
}

// Charge les salons publics auxquels l'utilisateur n'est pas membre
function useFetchPublicSalons(userId, t, setPublicSalons) {
    const fetchPublicSalons = useCallback(async () => {
        if (!userId) return;
        try {
            const data = await getSalonsPublicsNotMember(userId);
            setPublicSalons(data.data || data);
        } catch (e) {
            Alert.alert(t('erreur'), e?.message || String(e));
        }
    }, [userId, t, setPublicSalons]);

    useEffect(() => {
        fetchPublicSalons();
    }, [fetchPublicSalons]);

    return fetchPublicSalons;
}

// Sélection d’un salon + chargement des membres
function useSelectSalonLoader(setSelectedSalon, setShowSidebar, setSalonMembers, t) {
    return useCallback(
        async (salon) => {
            setSelectedSalon(salon);
            setShowSidebar(false);
            try {
                const salonMembersData = await getUserBySalonId(salon.id);
                const members = salonMembersData.data || salonMembersData;
                setSalonMembers(members);
            } catch (e) {
                Alert.alert(t('erreur'), e?.message || String(e));
            }
        },
        [setSelectedSalon, setShowSidebar, setSalonMembers, t]
    );
}

// Charge les messages d’un salon
function useSalonMessagesLoader(activeSalonId, setMessages) {
    useEffect(() => {
        if (!activeSalonId) return;

        (async () => {
            try {
                const res = await getMessageBySalonId(activeSalonId);
                const arr = toArray(res);

                const msgs = arr.map((m) => ({
                    id: m.id,
                    userId: m.user_id,
                    content: m.contenu,
                    date: new Date(m.date).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                    }),
                    salonId: activeSalonId,
                }));

                msgs.sort((a, b) => new Date(a.date) - new Date(b.date));

                setMessages((prev) => ({
                    ...prev,
                    [activeSalonId]: msgs,
                }));
            } catch (e) {
                console.error('[SALON] getMessageBySalonId failed:', e);
                setMessages((prev) => ({...prev, [activeSalonId]: []}));
            }
        })();
    }, [activeSalonId, setMessages]);
}

// Rejoindre un salon public
function useJoinSalon(t) {
    return useCallback(
        async (userId, salon, fetchSalons, fetchPublicSalons) => {
            try {
                await addMemberToSalon(userId, salon.id);
                await fetchSalons();
                await fetchPublicSalons();
                Alert.alert(
                    t('succes'),
                    t('vousAvezRejoint', {salon: salon.name})
                );
            } catch (e) {
                Alert.alert(t('erreur'), e?.message || String(e));
            }
        },
        [t]
    );
}

// Quitter un salon
function useLeaveSalon(t) {
    return useCallback(
        async (userId, salon, fetchSalons, fetchPublicSalons, setSelectedSalon) => {
            try {
                await removeMemberFromSalon(salon.id, userId);
                await fetchSalons();
                await fetchPublicSalons();
                Alert.alert(
                    t('succes'),
                    t('vousAvezQuitte', {salon: salon.name})
                );
                setSelectedSalon(null);
            } catch (e) {
                Alert.alert(t('erreur'), e?.message || String(e));
            }
        },
        [t]
    );
}

// Envoie d’un message en ligne dans un salon
function useSendSalonMessageOnline(t) {
    return useCallback(
        async ({activeSalonId, userId, content}) => {
            try {
                await createMessage({
                    dm_id: null,
                    salon_id: activeSalonId,
                    user_id: userId,
                    contenu: content,
                    channel_id: activeSalonId,
                });
                console.info('[Client] message créé');
            } catch (e) {
                Alert.alert(t('erreur'), e?.message || String(e));
            }
        },
        [t]
    );
}

// Envoie les messages offline quand la connexion revient
function useOfflineSalonSender(t) {
    return useCallback(
        async ({queueRef, activeSalonId, userId}) => {
            if (queueRef.current.length === 0) return;
            Alert.alert(t('connexionRecup'));

            while (queueRef.current.length > 0) {
                const msg = queueRef.current.shift();

                try {
                    await createMessage({
                        dm_id: null,
                        salon_id: activeSalonId,
                        user_id: userId,
                        contenu: msg.contenu,
                        channel_id: activeSalonId,
                    });
                    console.info('[Online] Message sent successfully');
                } catch (e) {
                    console.error('[Online] Failed to send message:', e);
                    Alert.alert(t('erreur'), e?.message || String(e));
                }
            }
        },
        [t]
    );
}

// Création de salon + auto-join + reload
function useCreateSalonFlow(t) {
    return useCallback(
        async (name, userId, fetchSalons, fetchPublicSalons) => {
            try {
                const salon = await createSalon(name);

                Alert.alert(t('succes'), t('salonCree', {salon: name}));

                await addMemberToSalon(userId, salon.data.id);

                await fetchSalons();
                await fetchPublicSalons();
            } catch (e) {
                Alert.alert(t('nomInvalide'), e?.message || String(e));
            }
        },
        [t]
    );
}

/* ---------------------- COMPOSANT PRINCIPAL ---------------------- */

export default function SalonsScreen() {
    const {t} = useTranslation();
    const [salons, setSalons] = useState([]);
    const [selectedSalon, setSelectedSalon] = useState(null);
    const [showSidebar, setShowSidebar] = useState(true);
    const [message, setMessage] = useState('');
    const [messages, setMessages] = useState({});
    const listRef = useRef(null);
    const [publicSalons, setPublicSalons] = useState([]);
    const [userId, setUserId] = useState(null);
    const [showModal, setShowModal] = useState(false);
    const [newSalonName, setNewSalonName] = useState('');
    const [salonMembers, setSalonMembers] = useState([]);
    const typingTimeoutRef = useRef(null);
    const [isTyping, setIsTyping] = useState(false);
    const [typingUser, setTypingUser] = useState(null);

    // Liste de messages offline pour les salons
    const listeMessageOfflineSalons = useRef([]);

    // détection de la connexion
    const {isConnected} = useContext(ConnectionContext);

    // hooks custom
    useSecureUserId(setUserId);
    const fetchSalons = useFetchSalons(userId, t, setSalons);
    const fetchPublicSalons = useFetchPublicSalons(
        userId,
        t,
        setPublicSalons
    );
    const handleSelectSalon = useSelectSalonLoader(
        setSelectedSalon,
        setShowSidebar,
        setSalonMembers,
        t
    );
    const joinSalon = useJoinSalon(t);
    const leaveSalon = useLeaveSalon(t);
    const sendSalonMessageOnline = useSendSalonMessageOnline(t);
    const sendOfflineSalonMessages = useOfflineSalonSender(t);
    const createSalonFlow = useCreateSalonFlow(t);

    const colorScheme = useColorScheme();
    const themeColors =
        colorScheme === 'dark'
            ? {background: '#111', text: '#fff'}
            : {background: '#fff', text: '#000'};

    const activeSalonId = selectedSalon?.id ?? null;

    const salonChannelName = useMemo(() => {
        if (!activeSalonId) return null;
        return `salon.${String(activeSalonId)}`;
    }, [activeSalonId]);

    const seenSalonMsgIdsRef = useRef(new Set());

    function notifyTyping(isTypingFlag) {
        if (!activeSalonId || !salonChannelName || !userId) return;

        const payload = {
            channel: salonChannelName,
            user_id: userId,
            isTyping: isTypingFlag,
        };

        sendTyping(activeSalonId, payload);
    }

    // WS
    useChannel(
        salonChannelName,
        (event) => {
            if (!activeSalonId) return;

            const payload = event;

            switch (payload.type) {
                case 'typing': {
                    const fromId = payload.user_id ?? payload.userId;
                    const isTypingFlag = !!payload.isTyping;

                    console.log('[WS typing handler]', {fromId, isTypingFlag});

                    if (fromId && fromId !== userId) {
                        setTypingUser(isTypingFlag ? fromId : null);
                    }
                    return;
                }

                case 'presence': {
                    const uid = payload.user_id;
                    const present = !!payload.estPresent;

                    if (uid && uid !== userId) {
                        setSalonMembers((prev) =>
                            prev.map((u) =>
                                u.id === uid ? {...u, estOnline: present} : u
                            )
                        );
                    }
                    console.log('[presence]', payload);
                    return;
                }

                case 'message': {
                    const {id, user_id, contenu, salon_id, date} = payload;

                    if (id && seenSalonMsgIdsRef.current.has(id)) return;
                    if (id) seenSalonMsgIdsRef.current.add(id);

                    const newMsg = {
                        id: id ?? Date.now(),
                        userId: user_id,
                        content: contenu ?? '',
                        date: new Date(date).toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"}),
                        salonId: salon_id,
                    };

                    setMessages((prev) => {
                        const list = prev[salon_id] ?? [];

                        const next = {...prev, [salon_id]: [...list, newMsg]};

                        next[salon_id].sort(
                            (a, b) => new Date(a.date) - new Date(b.date)
                        );
                        return next;
                    });
                    return;
                }

                default:
                    console.warn('[WS] event sans type connu', payload);
                    return;
            }
        },
        ['.message.sent', '.presence.updated', '.typing.updated']
    );

    // Messages du salon actif
    useSalonMessagesLoader(activeSalonId, setMessages);

    // Envoi messages offline lors de la reconnexion
    useEffect(() => {
        if (isConnected && activeSalonId && userId) {
            sendOfflineSalonMessages({
                queueRef: listeMessageOfflineSalons,
                activeSalonId,
                userId,
            });
        }
    }, [isConnected, activeSalonId, userId, sendOfflineSalonMessages]);

    const handleSelectPublicSalon = (salon) => {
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
                    onPress: () =>
                        joinSalon(userId, salon, fetchSalons, fetchPublicSalons),
                },
            ]
        );
    };

    const handleLeave = (salon) => {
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
                    onPress: () =>
                        leaveSalon(
                            userId,
                            salon,
                            fetchSalons,
                            fetchPublicSalons,
                            setSelectedSalon
                        ),
                },
            ]
        );
    };

    const handleSendMessage = () => {
        if (!selectedSalon || !message.trim()) return;

        if (isConnected) {
            sendSalonMessageOnline({
                activeSalonId,
                userId,
                content: message,
            });

            setMessage('');
            setIsTyping(false);
            notifyTyping(false);
            listRef.current?.scrollToEnd({animated: true});
        } else {
            Alert.alert(t('connexionPerdue'));

            const offlineMsg = {
                salon_id: activeSalonId,
                contenu: message,
            };
            listeMessageOfflineSalons.current.push(offlineMsg);
            setMessage('');
            setIsTyping(false);
            notifyTyping(false);
        }
    };

    const popUpConfirmSalonName = () => setShowModal(true);

    const handleAddSalon = async (name) => {
        console.log(name);
        await createSalonFlow(name, userId, fetchSalons, fetchPublicSalons);
    };

    // Présence
    useEffect(() => {
        if (!userId || !salonChannelName) return;

        const payloadOn = {
            id: Date.now(),
            user_id: userId,
            estPresent: true,
            channel: salonChannelName,
        };

        updatePresence(userId, payloadOn);

        return () => {
            const payloadOff = {
                ...payloadOn,
                id: Date.now() + 1,
                estPresent: false,
            };

            updatePresence(userId, payloadOff);
        };
    }, [userId, salonChannelName]);

    const typingLabel = typingUser
        ? `${
            salonMembers?.find(
                (u) => String(u.id) === String(typingUser)
            )?.name
        } ${t('enTraitDeTaper')}`
        : '';

    return (
        <SafeAreaView
            style={{flex: 1, backgroundColor: themeColors.background}}>
            <View
                style={[styles.container, {backgroundColor: themeColors.background}]}>
                {showSidebar && (
                    <View
                        style={[
                            styles.sidebar,
                            {backgroundColor: themeColors.background},
                        ]}>
                        <Text
                            style={[
                                styles.sidebarTitle,
                                {color: themeColors.text},
                            ]}>
                            {t('salons')}
                        </Text>

                        <FlatList
                            data={salons}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => (
                                <TouchableOpacity
                                    onPress={() => handleSelectSalon(item)}>
                                    <Text
                                        style={[
                                            styles.salonItem,
                                            {color: themeColors.text},
                                        ]}>
                                        {item.name}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        />

                        <Text
                            style={[
                                styles.sidebarTitle,
                                {color: themeColors.text},
                            ]}>
                            {t('salonsPublics')}
                        </Text>
                        <FlatList
                            data={publicSalons}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => (
                                <TouchableOpacity
                                    onPress={() =>
                                        handleSelectPublicSalon(item)
                                    }>
                                    <Text
                                        style={[
                                            styles.salonItem,
                                            {color: themeColors.text},
                                        ]}>
                                        {item.name}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        />

                        <TouchableOpacity
                            style={styles.addButton}
                            onPress={popUpConfirmSalonName}>
                            <Text style={{color: 'white'}}>
                                {t('ajouter')}
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}

                {selectedSalon && (
                    <View
                        style={[
                            styles.chatContainer,
                            {backgroundColor: themeColors.background},
                        ]}>
                        <View
                            style={[
                                styles.chatHeader,
                                {backgroundColor: themeColors.background},
                            ]}>
                            <TouchableOpacity
                                onPress={() => setShowSidebar(true)}>
                                <Text
                                    style={[
                                        styles.backButton,
                                        {color: themeColors.text},
                                    ]}>
                                    {t('retour')}
                                </Text>
                            </TouchableOpacity>
                            <Text
                                style={[
                                    styles.chatTitle,
                                    {color: themeColors.text},
                                ]}>
                                {selectedSalon.name}
                            </Text>

                            <TouchableOpacity
                                style={{
                                    backgroundColor: 'red',
                                    padding: 10,
                                    borderRadius: 8,
                                    alignItems: 'center',
                                    marginTop: 10,
                                }}
                                onPress={() => handleLeave(selectedSalon)}>
                                <Text
                                    style={{
                                        color: 'white',
                                        fontWeight: 'bold',
                                    }}>
                                    {t('leave')}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <FlatList
                            ref={listRef}
                            style={styles.chatMessages}
                            data={
                                selectedSalon
                                    ? messages[selectedSalon.id] || []
                                    : []
                            }
                            keyExtractor={(item) => String(item.id)}
                            renderItem={({item}) => {
                                const author =
                                    salonMembers?.find(
                                        (u) =>
                                            String(u.id) ===
                                            String(item.userId)
                                    )?.name ?? `#${item.userId}`;

                                return (
                                    <View style={{marginBottom: 10}}>
                                        <Text
                                            style={{
                                                color: themeColors.text,
                                                fontWeight: '600',
                                            }}>
                                            {author}{' '}
                                            <Text
                                                style={{
                                                    color: '#888',
                                                    fontWeight: '400',
                                                }}>
                                                {item.date}
                                            </Text>
                                        </Text>
                                        <Text
                                            style={{
                                                color: themeColors.text,
                                            }}>
                                            {item.content}
                                        </Text>
                                    </View>
                                );
                            }}
                            onContentSizeChange={() =>
                                listRef.current?.scrollToEnd({animated: true})
                            }
                        />

                        {typingLabel && (
                            <Text
                                style={[
                                    styles.typingIndicator,
                                    {color: themeColors.text},
                                ]}>
                                {typingLabel}
                            </Text>
                        )}

                        <View
                            style={[
                                styles.messageInputContainer,
                                {backgroundColor: themeColors.background},
                            ]}>
                            <TextInput
                                style={styles.messageInput}
                                placeholder={t('ecrire')}
                                placeholderTextColor="#888"
                                value={message}
                                onChangeText={(txt) => {
                                    setMessage(txt);

                                    const nowTyping =
                                        txt.trim().length > 0;

                                    if (nowTyping && !isTyping) {
                                        setIsTyping(true);
                                        notifyTyping(true);
                                    }

                                    if (!nowTyping && isTyping) {
                                        setIsTyping(false);
                                        notifyTyping(false);
                                    }

                                    if (typingTimeoutRef.current) {
                                        clearTimeout(
                                            typingTimeoutRef.current
                                        );
                                    }
                                    if (nowTyping) {
                                        typingTimeoutRef.current =
                                            setTimeout(() => {
                                                setIsTyping(false);
                                                notifyTyping(false);
                                            }, 3000);
                                    }
                                }}
                                onSubmitEditing={() => {
                                    handleSendMessage();
                                    setIsTyping(false);
                                    notifyTyping(false);
                                }}
                            />
                            <TouchableOpacity
                                style={styles.sendButton}
                                onPress={handleSendMessage}>
                                <Text style={{color: 'white'}}>
                                    {t('envoyer')}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}

                {selectedSalon && (
                    <View
                        style={[
                            styles.membersContainer,
                            {backgroundColor: themeColors.background},
                        ]}>
                        <Text
                            style={[
                                styles.sidebarTitle,
                                {color: themeColors.text},
                            ]}>
                            {t('membres')}
                        </Text>
                        <FlatList
                            data={salonMembers}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => (
                                <Text style={{color: themeColors.text}}>
                                    {item.name}
                                </Text>
                            )}
                        />
                    </View>
                )}

                <Modal visible={showModal} transparent animationType="slide">
                    <View
                        style={{
                            flex: 1,
                            justifyContent: 'center',
                            alignItems: 'center',
                            backgroundColor: 'rgba(0,0,0,0.5)',
                        }}>
                        <View
                            style={{
                                backgroundColor: 'white',
                                padding: 20,
                                borderRadius: 10,
                                width: 300,
                            }}>
                            <Text
                                style={{
                                    fontSize: 18,
                                    marginBottom: 10,
                                }}>
                                {t('entrerNomSalon')}
                            </Text>
                            <TextInput
                                value={newSalonName}
                                onChangeText={setNewSalonName}
                                placeholder={t('nomSalon')}
                                style={{
                                    borderWidth: 1,
                                    borderColor: '#ccc',
                                    borderRadius: 8,
                                    padding: 8,
                                    marginBottom: 10,
                                }}
                            />
                            <View
                                style={{
                                    flexDirection: 'row',
                                    justifyContent: 'flex-end',
                                }}>
                                <TouchableOpacity
                                    onPress={() => setShowModal(false)}>
                                    <Text style={{marginRight: 15}}>
                                        {t('annuler')}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => {
                                        if (newSalonName.trim()) {
                                            handleAddSalon(
                                                newSalonName.trim()
                                            );
                                            setNewSalonName('');
                                            setShowModal(false);
                                        } else {
                                            Alert.alert(
                                                t('erreur'),
                                                t('nomInvalide')
                                            );
                                        }
                                    }}>
                                    <Text
                                        style={{fontWeight: 'bold'}}>
                                        {t('confirmer')}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        flexDirection: 'row',
    },
    membersContainer: {
        width: 100,
        backgroundColor: '#222',
        padding: 10,
        height: 300,
        overflow: 'hidden',
        position: 'absolute',
        bottom: 110,
        right: 0,
    },
    sidebar: {
        width: 200,
        backgroundColor: '#222',
        padding: 10,
    },
    sidebarTitle: {
        color: 'white',
        fontSize: 18,
        marginBottom: 10,
    },
    salonItem: {
        color: '#fff',
        paddingVertical: 8,
    },
    addButton: {
        marginTop: 10,
        padding: 10,
        backgroundColor: '#007AFF',
        borderRadius: 8,
        alignItems: 'center',
    },
    chatContainer: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    chatHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
        backgroundColor: '#eee',
    },
    backButton: {
        fontSize: 20,
        marginRight: 10,
    },
    chatTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    chatMessages: {
        flex: 1,
        padding: 10,
    },
    messageInputContainer: {
        flexDirection: 'row',
        padding: 10,
        backgroundColor: '#fff',
    },
    messageInput: {
        flex: 1,
        borderColor: '#ccc',
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 10,
        color: '#000',
    },
    sendButton: {
        marginLeft: 10,
        paddingHorizontal: 15,
        backgroundColor: '#007AFF',
        borderRadius: 8,
        justifyContent: 'center',
    },
    typingIndicator: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        fontSize: 12,
        color: '#888',
    },
});
