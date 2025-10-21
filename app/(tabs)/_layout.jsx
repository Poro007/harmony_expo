import {Tabs} from 'expo-router';
import React, {useState, useEffect} from 'react';
import {HapticTab} from '@/components/haptic-tab';
import {IconSymbol} from '@/components/ui/icon-symbol';
import {Colors} from '@/constants/theme';
import {useTranslation} from "react-i18next";
import NetInfo from '@react-native-community/netinfo';
import {View, Text, StyleSheet, TouchableOpacity, useColorScheme, Switch, Appearance} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import {
    setLang,
    setTheme
} from '@/data/apiManager';

export default function TabLayout() {
    const colorScheme = useColorScheme();
    const {t, i18n} = useTranslation();
    const [isConnected, setIsConnected] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);

    const {theme, toggleTheme} = useColorScheme();

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener(state => {
            setIsConnected(state.isConnected);
        });

        const isAdmin = async () => {
            const admin = await SecureStore.getItemAsync('is_admin');
            setIsAdmin(admin === 'true');
        };

        isAdmin();

        return () => unsubscribe();
    }, []);

    const changementDeTheme = async () => {
        const newTheme = colorScheme === 'dark' ? 'light' : 'dark';
        Appearance.setColorScheme(newTheme);
        console.log('changement de theme ', newTheme);

        try {
            const userId = await SecureStore.getItemAsync('userId');
            if (!userId) {
                console.error('User ID not found');
                return;
            }

            console.log('Changement de theme pour le user:', userId);

            await setTheme(userId, newTheme === 'light' ? 1 : 0);
            console.log('pref is_light mode = ', newTheme === 'light' ? 1 : 0);
        } catch (error) {
            console.error('lololol youre so bad lmao :', error);
        }
    }

    const changeLang = async () => {
        const newLanguage = i18n.language === 'en' ? 'fr' : 'en';
        i18n.changeLanguage(newLanguage);

        console.log('Changing language to:', newLanguage);

        try {
            const userId = await SecureStore.getItemAsync('userId');
            if (!userId) {
                console.error('User ID not found');
                return;
            }

            console.log('Updating language for user ID:', userId);

            await setLang(userId, newLanguage);
            console.log('Language updated successfully in the API');
        } catch (error) {
            console.error('Error updating language in the API:', error);
        }
    };

    return (
        <View style={{flex: 1}}>
            <SafeAreaView style={styles.funnyButtons}>
                <TouchableOpacity style={styles.languageButton} onPress={changeLang}>
                    <Text style={styles.languageButtonText}>
                        {i18n.language === 'en' ? 'FR' : 'EN'}
                    </Text>
                </TouchableOpacity>

                <View style={styles.themeButton}>
                    <Text style={styles.themeButtonText}>Mode</Text>
                    <Switch
                        value={colorScheme === 'dark'}
                        onChange={() => {
                            changementDeTheme();
                            //Appearance.setColorScheme(colorScheme === 'dark' ? 'light' : 'dark');
                        }}
                    />
                </View>
            </SafeAreaView>

            <Tabs
                screenOptions={{
                    tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
                    headerShown: false,
                    tabBarButton: HapticTab,
                }}
                options={{
                    headerShown: false,
                }}>
                <Tabs.Screen
                    name="index"
                    options={{
                        title: t('accueil'),
                        tabBarIcon: ({color}) => <IconSymbol size={28} name="house.fill" color={color}/>,
                    }}
                />
                <Tabs.Screen
                    name="salons"
                    options={{
                        title: t('salons'),
                        tabBarIcon: ({color}) => <IconSymbol size={28} name="salons.fill" color={color}/>,
                    }}
                />
                <Tabs.Screen
                    name="dm"
                    options={{
                        title: t('dm'),
                        tabBarIcon: ({color}) => <IconSymbol size={28} name="message.fill" color={color}/>,
                    }}
                />
                <Tabs.Screen
                    name="admin"
                    options={{
                        href: isAdmin ? 'admin' : null,
                        title: t('admin'),
                        tabBarIcon: ({ color }) => <IconSymbol size={28} name="admin.fill" color={color} />,
                    }}
                />
            </Tabs>


            {!isConnected && (
                <View style={styles.offlineBanner}>
                    <Text style={styles.offlineText}>{t('noInternet')}</Text>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    languageButton: {
        position: 'absolute', // Ensure it's positioned on the screen
        top: 20, // Adjust as needed
        right: 20, // Adjust as needed
        padding: 10,
        backgroundColor: '#007AFF', // Visible background color
        borderRadius: 5,
        zIndex: 10, // Ensure it appears above other elements
    },
    funnyButtons: {
        marginTop: 28, // espace depuis le haut
        paddingHorizontal: 12,
    },
    themeButton: {
        position: 'absolute',
        top: 15,
        right: 80,
        paddingVertical: 4,
        paddingHorizontal: 8,
        backgroundColor: '#007AFF',
        borderRadius: 20,
        zIndex: 10,

        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    themeButtonText: {
        color: 'white',
        fontWeight: '600',
        fontSize: 13,
    },
    languageButtonText: {
        color: 'white',
        fontWeight: 'bold',
    },
    offlineBanner: {
        backgroundColor: 'red',
        padding: 10,
        alignItems: 'center',
    },
    offlineText: {
        color: 'white',
        fontWeight: 'bold',
    },
});