import {Tabs} from 'expo-router';
import React, {useState, useEffect} from 'react';
import {HapticTab} from '@/components/haptic-tab';
import {IconSymbol} from '@/components/ui/icon-symbol';
import {Colors} from '@/constants/theme';
import {useColorScheme} from '@/hooks/use-color-scheme';
import {useTranslation} from "react-i18next";
import NetInfo from '@react-native-community/netinfo';
import {View, Text, StyleSheet} from 'react-native';

export default function TabLayout() {
    const colorScheme = useColorScheme();
    const {t} = useTranslation();
    const [isConnected, setIsConnected] = useState(true);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener(state => {
            setIsConnected(state.isConnected);
        });

        return () => unsubscribe();
    }, []);

    return (
        <View style={{flex: 1}}>
            <Tabs
                screenOptions={{
                    tabBarActiveTintColor: Colors[colorScheme ?? 'light'].tint,
                    headerShown: false,
                    tabBarButton: HapticTab,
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