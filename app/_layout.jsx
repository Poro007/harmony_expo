import React from 'react';
import {DarkTheme, DefaultTheme, ThemeProvider} from '@react-navigation/native';
import {StatusBar} from 'expo-status-bar';
import 'react-native-reanimated';
import {useState, useEffect} from 'react';
import * as SecureStore from 'expo-secure-store';
import {Stack} from 'expo-router';
import {View, ActivityIndicator, useColorScheme} from 'react-native';
import {ConnectionProvider} from './context/ConnectionContext'

export const unstable_settings = {};

export default function RootLayout() {
    const colorScheme = useColorScheme();
    const [tokenExists, setTokenExists] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const checkAuth = async () => {
            try {
                const token = await SecureStore.getItemAsync('authToken');
                console.log('TOKEN:', token);
                if (token) setTokenExists(true);
            } catch (e) {
                console.error(e);
            } finally {
                setLoading(false);
            }
        };
        checkAuth();
    }, []);

    if (loading) {
        return (
            <View style={{flex: 1, justifyContent: 'center', alignItems: 'center'}}>
                <ActivityIndicator size="large" color="#4A90E2"/>
            </View>
        );
    }

    return (
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
            <ConnectionProvider>
                <Stack>
                    <Stack.Screen name="auth/index" options={{headerShown: false}}/>
                    <Stack.Screen name="(tabs)" options={{headerShown: false}}/>
                    <Stack.Screen name="modal" options={{presentation: 'modal', title: 'Modal'}}/>
                </Stack>
                <StatusBar style="auto"/>
            </ConnectionProvider>
        </ThemeProvider>
    );
}
