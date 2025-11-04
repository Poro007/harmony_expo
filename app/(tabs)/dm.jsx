import {
    View,
    Text,
    TouchableOpacity,
    TextInput,
    StyleSheet,
    FlatList,
    Alert,
    useColorScheme, Modal,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {useEffect, useMemo, useRef, useState, useContext} from 'react';
import {
    createDm,
    createMessage, getDmEntreUsers,
    getDmsById, getDmUsers,
    getMessageByDmId,
    getOtherUserByDmId, getUsers,
} from '../../data/apiManager';
import {useChannel} from '../../data/useDmChannel';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import {Colors} from '../../constants/theme';
import RNPickerSelect from 'react-native-picker-select';
import NetInfo from '@react-native-community/netinfo';
import {ConnectionContext} from '../context/ConnectionContext';

// Configuration des notifications
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true, // <-- permet le popup
        shouldPlaySound: false,
        shouldSetBadge: false,
    }),
});

export default function DmPage() {
    const {t} = useTranslation();

    const [userId, setUserId] = useState(null);
    const [users, setUsers] = useState([]);
    const [dmConversations, setDmConversations] = useState([]);
    const [selectedUserId, setSelectedUserId] = useState('');
    const [allUsers, setAllUsers] = useState([]);
    const [selectedUser, setSelectedUser] = useState(null);
    const [text, setText] = useState('');
    const [typingUser, setTypingUser] = useState(null);
    const messagesEndRef = useRef(null);
    const [dmUser, setDmUser] = useState([]);
    const colorScheme = useColorScheme();
    const themeColors = Colors[colorScheme ?? 'light'];

    const seenIdsRef = useRef(new Set());
    const listRef = useRef(null);
    const [showModal, setShowModal] = useState(false);

    const currentUserId = parseInt(userId, 10);

    // array que je vais utiliser pour stocker les messages qui envoyés en offline.
    const listeMessageOffline = useRef([]);

    const { isConnected } = useContext(ConnectionContext);

    const toArray = (x) =>
        Array.isArray(x) ? x : Array.isArray(x?.data) ? x.data : [];

    // GET userId from SecureStore
    useEffect(() => {
        const fetchUserId = async () => {
            try {
                const id = await SecureStore.getItemAsync('userId');
                setUserId(id); // Stocke l'userId dans l'état
            } catch (error) {
                Alert.alert('Error fetching userId:', error);
            }
        };

        fetchUserId();
    }, []);

    useEffect(() => {
        if (userId) {
            fetchAllUsers();
        }
    }, [userId, dmConversations]);

    const fetchAllUsers = async () => {
        try {
            const res = await getUsers();
            const all = res.data;

            const existingDmUserIds = new Set(
                dmConversations.map(dm =>
                    dm.userId1 === currentUserId ? dm.userId2 : dm.userId1
                )
            );
            const others = all.filter(u =>
                u.id !== currentUserId && !existingDmUserIds.has(u.id)
            );

            setAllUsers(others);
        } catch (e) {
            console.error("Erreur lors du chargement des utilisateurs:", e);
        }
    };
    // Servira a rafraichir la liste des dms après en avoir ajouté un
    const [dmAdded, setDmAdded] = useState(false);

    // get tout les dms et messages du user
    useEffect(() => {
        if (!currentUserId) return;

        (async () => {
            try {
                const rawDms = await getDmsById(currentUserId);
                const dms = toArray(rawDms);
                const dataUsers = await getOtherUserByDmId(currentUserId);
                setUsers(toArray(dataUsers));

                const convs = await Promise.all(
                    dms.map(async (dm) => {
                        const rawMsgs = await getMessageByDmId(dm.id); // GET /messages/{dmId}/message
                        const msgs = toArray(rawMsgs);
                        return {
                            id: dm.id,
                            userId1: dm.user_id1,
                            userId2: dm.user_id2,
                            dm_id: dm.id,
                            messages: msgs.map((m) => ({
                                id: m.id,
                                userId: m.user_id,
                                content: m.contenu,
                                date: new Date(m.date).toLocaleTimeString([], {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                }),
                                dm_id: dm.id,
                            })),
                        };
                    })
                );

                convs.forEach((c) =>
                    c.messages.sort(
                        (a, b) => new Date(a.date) - new Date(b.date)
                    )
                );
                setDmConversations(convs);

                if (!selectedUserId && convs.length) {
                    const first = convs[0];
                    setSelectedUserId(
                        first.userId1 === currentUserId ? first.userId2 : first.userId1
                    );
                }
            } catch (e) {
                Alert.alert('[BOOT] load error:', e.message);
                setDmConversations([]); // évite l'état bancal
            }
        })();
    }, [currentUserId, dmAdded]);

    useEffect(() => {
        registerForNotifications();
    }, []);

    // TODO APPELE AVEC await handleNotif() quand on recevra un message
    //  et changer le title et body par les bonnes valeurs
    const handleNotif = async (
        title = 'Nouveau message',
        body = 'Le message recu'
    ) => {
        const userGetNotif = await SecureStore.getItemAsync('userId');

        if (userGetNotif !== 'true') {
            await Notifications.scheduleNotificationAsync({
                content: {title, body},
                trigger: null,
            });
        }
    };

    //TODO MODIFIER LA LOGIQUE POUR QUE CA FONCTIONNE AVEC PUB SUB
    useEffect(() => {
        const interval = setInterval(() => {
            setUsers((prev) =>
                prev.map((u) =>
                    u.id !== currentUserId
                        ? {...u, online: Math.random() > 0.3}
                        : {...u, online: true}
                )
            );
        }, 5000);
        return () => clearInterval(interval);
    }, [currentUserId]);

    const getUserById = (id) => users.find((u) => u.id === id);

    const currentDM = useMemo(() => {
        return dmConversations.find(
            (dm) =>
                (dm.userId1 === currentUserId && dm.userId2 === selectedUserId) ||
                (dm.userId1 === selectedUserId && dm.userId2 === currentUserId)
        );
    }, [dmConversations, currentUserId, selectedUserId]);

    // Channel id ex. 13
    const [channelId, setChannelId] = useState(null);

    const [channelName, setChannelName] = useState(null);

    useEffect(() => {
        const fetchChannelName = async () => {
            if (!currentUserId || !selectedUserId) return;

            try {
                const dmid = await getDmEntreUsers(currentUserId, selectedUserId);
                console.log("mon return de mon id", dmid);
                if (dmid) {
                    setChannelName(`dm.${dmid.data.id}`);
                    setChannelId(dmid.data.id);
                } else {
                    setChannelName(null);
                    console.error("DM ID not found");
                }
            } catch (error) {
                console.error("imgmdoi si ca ce rend ici:", error);
                setChannelName(null);
            }
        };

        fetchChannelName();
    }, [currentUserId, selectedUserId]);

    // abonnement au channel
    useChannel(
        channelName,
        ({message}) => {
            if (!currentUserId || !selectedUserId) return;

            const serverId = message.id ?? null;
            if (serverId) seenIdsRef.current.add(serverId);

            const newMsg = {
                id: serverId ?? Date.now(),
                userId: message.user_id ?? message.userId,
                content: message.contenu ?? message.content ?? '',
                date: new Date().toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                }),
                userId1: currentUserId,
                userId2: selectedUserId,
                dm_id: message.dm_id,
            };

            setDmConversations((prev) => {
                const idx = prev.findIndex((dm) => dm.dm_id === message.dm_id);
                if (idx !== -1) {
                    const copy = [...prev];
                    copy[idx] = {
                        ...copy[idx],
                        dm_id: copy[idx].dm_id ?? newMsg.dm_id,
                        messages: [...copy[idx].messages, newMsg],
                    };
                    return copy;
                }
                return [
                    ...prev,
                    {
                        id: channelId,
                        userId1: currentUserId,
                        userId2: selectedUserId,
                        messages: [newMsg],
                    },
                ];
            });
        },
        ['.message.sent']
    );

    // Avoir le bon dmId
    const getDmId = (userId, otherUserId) => {
        const dm = dmConversations.find(
            (d) =>
                (d.userId1 === userId && d.userId2 === otherUserId) ||
                (d.userId1 === otherUserId && d.userId2 === userId)
        );
        console.log(dm);
        return dm?.dm_id ?? null;
    };

    // envoi message du client et réponse de l'api
    const sendMessage = async (msgText) => {

        if (!msgText.trim() || !selectedUserId) return;

        const dmId = getDmId(currentUserId, selectedUserId);

        if (isConnected) {

            console.log('online dmid:', dmId);
            // message client
            await createMessage({
                dm_id: dmId,
                salon_id: null,
                user_id: currentUserId,
                contenu: msgText,
                channel_id: channelId,
            });
            console.info('[Client] message créé');

            setText('');
            setTimeout(() => listRef.current?.scrollToEnd({animated: true}), 100);

        } else {

            //juste pour voir si on si rend bien
            Alert.alert("Vous êtes hors ligne. Le message sera envoyé une fois la connexion rétablie.");
            // stocker le message dans la liste des messages offline
            const offlineMessage = {
                dm_id: dmId,
                content: msgText,
            };
            listeMessageOffline.current.push(offlineMessage);

            setText('');

        }
    };

    // Liste contacts et dernier message
    const userDms = dmConversations
        .map((dm) => {
            const otherId =
                dm.userId1 === currentUserId ? dm.userId2 : dm.userId1;
            const otherUser = users.find((u) => u.id === otherId);
            return {
                ...dm,
                otherUser,
                messages: dm.messages || [],
                lastMessage: (dm.messages || []).at(-1)
            };
        })
        .filter((dm) => dm.otherUser);

    const currentDMView = currentDM || {messages: []};

    const popUpSelectUsername = () => setShowModal(true);

    const handleCreateDm = async () => {
        if (!selectedUser) {
            Alert.alert(t('erreur'), t('selectionnerUtilisateur'));
            return;
        }

        const alreadyExists = dmConversations.some(
            (dm) =>
                (dm.userId1 === currentUserId && dm.userId2 === selectedUser) ||
                (dm.userId1 === selectedUser && dm.userId2 === currentUserId)
        );

        if (alreadyExists) {
            Alert.alert(t('dmExisteDeja'));
            setShowModal(false);
            return;
        }

        try {
            const response = await createDm({user_id1: currentUserId, user_id2: selectedUser});
            const newDm = response.data;

            setDmConversations(prev => [
                ...prev,
                {
                    ...newDm,
                    messages: [],
                }
            ]);

            setSelectedUserId(selectedUser);
            setShowModal(false);
            Alert.alert(t('succes'), t('dmCree'));


            setDmAdded((prev) => !prev);

            await fetchAllUsers();

        } catch (e) {
            console.error(e);
            Alert.alert(t('erreur'), e.message || t('errCreationDm'));
        }
    };


    // envoi des messages stockés en offline lors de la reconnexion duh
    const envoieMessageOffline = async () => {
        console.log("{Envoi des messages offline...}");
        Alert.alert("Vous êtes de nouveau en ligne. Envoi des messages en attente...");
        while (listeMessageOffline.current.length > 0) {
            const message = listeMessageOffline.current.shift();

            try {
                // On envoie le message au serveur
                await createMessage({
                    dm_id: message.dm_id,
                    salon_id: null,
                    user_id: currentUserId,
                    contenu: message.content,
                    channel_id: channelId,
                });

                //log pour être sur que ca marche
                console.info('[Offline] Message sent:', message.content);

                // ne devrais pas être utiliser car on fait déja ca dans le CreateMessage....
                // echo.channel(`dm.${message.dm_id}`).whisper('message.sent', message);

            } catch (error) {

                //crée le message
                const offlineMessage = {
                    dm_id: dmId,
                    content: msgText,
                };
                // on le met dans la liste des messages offline
                listeMessageOffline.current.push(offlineMessage);

                console.info('[Offline] ', msgText);
            }
        }
    };


    // Traite les messages offline lors de la reconnexion
    useEffect(() => {
        if (isConnected) {
            envoieMessageOffline();
        }
    }, [isConnected]);


    return (
        <SafeAreaView
            style={{flex: 1, backgroundColor: themeColors.background}}
        >
            <View
                style={[styles.container, {backgroundColor: themeColors.background}]}
            >
                <View
                    style={[styles.sidebar, {backgroundColor: themeColors.background}]}
                >
                    <Text style={[{color: themeColors.text}]}>
                        {t('contacts')}
                    </Text>

                    <FlatList
                        data={userDms}
                        keyExtractor={(item) => item.id.toString()}
                        renderItem={({item}) => (
                            <TouchableOpacity
                                onPress={() => setSelectedUserId(item.otherUser.id)}
                            >
                                <View>
                                    <Text>
                                        <View
                                            style={[
                                                styles.statusDot,
                                                {
                                                    backgroundColor: item.otherUser.online
                                                        ? 'green'
                                                        : 'gray',
                                                },
                                            ]}
                                        />
                                        <Text style={[styles.contactName, {color: themeColors.text}]}>
                                            {' '}
                                            {item.otherUser.name}
                                        </Text>
                                    </Text>

                                    <Text style={styles.lastMessage}>
                                        {item.lastMessage
                                            ? item.lastMessage.content
                                            : 'Aucun message'}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        )}
                    />

                    <TouchableOpacity style={styles.addButton} onPress={popUpSelectUsername}>
                        <Text style={{color: 'white'}}>{t('ajouter')}</Text>
                    </TouchableOpacity>

                    <Modal visible={showModal} transparent animationType="slide">
                        <View style={styles.modalOverlay}>
                            <View style={styles.modalContainer}>
                                <Text style={styles.modalTitle}>{t('selectionnerUtilisateur')}</Text>

                                <RNPickerSelect
                                    onValueChange={(value) => setSelectedUser(value)}
                                    items={allUsers.map(u => ({
                                        label: u.name,
                                        value: u.id,
                                    }))}
                                    placeholder={{label: t('choisirUtilisateur'), value: null}}
                                    style={pickerSelectStyles}
                                    value={selectedUser}
                                />

                                <View style={styles.modalActions}>
                                    <TouchableOpacity onPress={() => setShowModal(false)}>
                                        <Text style={{marginRight: 15}}>{t('annuler')}</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity onPress={handleCreateDm}>
                                        <Text style={{fontWeight: 'bold'}}>{t('confirmer')}</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        </View>
                    </Modal>
                </View>

                {/* Main Chat */}
                <View style={styles.main}>
                    <View style={styles.header}>
                        <Text style={[styles.contactName, {color: themeColors.text}]}>
                            {getUserById(selectedUserId)?.name}{' '}
                            {getUserById(selectedUserId)?.online ? '🟢' : '⚪'}
                        </Text>
                    </View>

                    <View style={styles.messages} ref={messagesEndRef}>
                        <FlatList
                            ref={listRef}
                            data={currentDMView.messages}
                            keyExtractor={(item) => item.id.toString()}
                            renderItem={({item}) => (
                                <View
                                    key={item.id}
                                    style={[
                                        styles.messageContainer,
                                        {
                                            justifyContent:
                                                item.userId === currentUserId
                                                    ? 'flex-end'
                                                    : 'flex-start',
                                        },
                                    ]}
                                >
                                    <View style={styles.messageBubble}>
                                        <Text
                                            style={[styles.contactName, {color: themeColors.text}]}>{item.content}</Text>
                                        <Text
                                            style={[styles.messageDate, {color: themeColors.text}]}>{item.date}</Text>
                                    </View>
                                </View>
                            )}
                            onContentSizeChange={() => listRef.current?.scrollToEnd({animated: true})}
                        />
                    </View>

                    {/* TODO REFAIRE LA LOGIQUE POUR FONCTIONNER EN PUB EN SUB*/}
                    {typingUser === selectedUserId && (
                        <Text style={[styles.typingIndicator, {color: themeColors.text}]}>
                            {getUserById(typingUser)?.name} {t('enTraitDeTaper')}
                        </Text>
                    )}

                    <View style={styles.inputContainer}>
                        <TextInput
                            style={styles.textInput}
                            value={text}
                            onChangeText={setText}
                            onSubmitEditing={() => sendMessage(text)}
                            placeholder={t('écrireMessage')}
                        />
                        <TouchableOpacity
                            style={styles.sendButton}
                            onPress={() => sendMessage(text)}
                        >
                            <Text>{t('envoyer')}</Text>
                        </TouchableOpacity>
                    </View>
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
    container: {
        flex: 1,
        flexDirection: 'row',
    },
    sidebar: {
        width: 150,
        borderRightWidth: 1,
        borderRightColor: '#ccc',
        padding: 16,
    },
    sidebarTitle: {
        fontSize: 20,
        marginBottom: 16,
    },
    contactName: {
        fontSize: 16,
        fontWeight: 'bold',
        color: 'white',
    },
    dmItem: {
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    selectedDmItem: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 4,
    },
    statusDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        marginRight: 10,
    },
    lastMessage: {
        marginBottom: 10,
        fontSize: 12,
        color: 'gray',
    },
    main: {
        flex: 1,
        flexDirection: 'column',
    },
    header: {
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#ccc',
    },
    messages: {
        flex: 1,
        padding: 16,
    },
    messageContainer: {
        marginBottom: 8,
        flexDirection: 'row',
    },
    messageBubble: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 10,
        paddingVertical: 8,
        paddingHorizontal: 16,
        maxWidth: '60%',
    },
    messageDate: {
        fontSize: 10,
        color: 'gray',
        textAlign: 'right',
        marginTop: 4,
    },
    typingIndicator: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        color: 'gray',
    },
    inputContainer: {
        flexDirection: 'row',
        borderTopWidth: 1,
        borderTopColor: '#ccc',
        padding: 8,
        alignItems: 'center',
    },
    textInput: {
        flex: 1,
        borderWidth: 1,
        borderColor: '#ccc',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 6,
        color: 'white',
    },
    sendButton: {
        marginLeft: 8,
        paddingHorizontal: 16,
        paddingVertical: 8,
        backgroundColor: '#e0e0e0',
        borderRadius: 6,
    },
    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)'
    },
    modalContainer: {
        backgroundColor: 'white',
        padding: 20,
        borderRadius: 10,
        width: 300
    },
    modalTitle: {
        fontSize: 18,
        marginBottom: 10
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end'
    },
    addButton: {
        marginTop: 10,
        padding: 10,
        backgroundColor: '#007AFF',
        borderRadius: 8,
        alignItems: 'center'
    },
});

const pickerSelectStyles = StyleSheet.create({
    inputIOS: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 8,
        padding: 10,
        marginBottom: 15,
        fontSize: 16,
        color: '#000',
    },
    inputAndroid: {
        borderWidth: 1,
        borderColor: '#ccc',
        borderRadius: 8,
        padding: 10,
        marginBottom: 15,
        fontSize: 16,
        color: '#000',
    },
});