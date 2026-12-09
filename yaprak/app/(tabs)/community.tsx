import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CommunityFeed } from '../../src/components/CommunityFeed';
import { ExploreBody } from '../../src/components/ExploreBody';
import { HubBody } from '../messages/index';
import { GroupsBody } from '../messages/groups';
import { RoomsBody } from '../messages/rooms';
import { FriendsBody } from '../messages/friends';
import Clubs from '../clubs/index';
import Contests from '../contests/index';
import { colors, rounds } from '../../src/lib/theme';

const SECTIONS = [['feed', 'Akış'], ['explore', 'Keşif'], ['messages', 'Mesajlar'], ['groups', 'Gruplar'], ['rooms', 'Odalar'], ['friends', 'Arkadaşlar'], ['clubs', 'Kulüpler'], ['contests', 'Yarışmalar']] as const;
type Section = typeof SECTIONS[number][0];

/** Alt sekme: Topluluk — akış, sohbet, gruplar, odalar, arkadaşlar, kulüpler ve yarışmalar tek yerde. */
export default function Community() {
  const { section, t } = useLocalSearchParams<{ section?: string; t?: string }>();
  const [sec, setSec] = useState<Section>('feed');
  useEffect(() => { if (section && SECTIONS.some(([k]) => k === section)) setSec(section as Section); }, [section, t]);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ height: 50, flexGrow: 0 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8, alignItems: 'center', height: 50 }}>
          {SECTIONS.map(([k, l]) => { const on = sec === k; return (
            <Pressable key={k} onPress={() => setSec(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ minHeight: 36, paddingHorizontal: 16, borderRadius: rounds.pill, justifyContent: 'center', backgroundColor: on ? colors.brand : colors.lavenderTint }}>
              <Text style={{ color: on ? colors.onBrand : colors.ink, fontSize: 14, fontWeight: '600' }}>{l}</Text>
            </Pressable>); })}
        </ScrollView>
      </View>
      <View style={{ flex: 1 }}>
        {sec === 'feed' && <CommunityFeed />}
        {sec === 'explore' && <ExploreBody />}
        {sec === 'messages' && <HubBody embedded />}
        {sec === 'groups' && <GroupsBody embedded />}
        {sec === 'rooms' && <RoomsBody embedded />}
        {sec === 'friends' && <FriendsBody embedded />}
        {sec === 'clubs' && <Clubs />}
        {sec === 'contests' && <Contests />}
      </View>
    </View>
  );
}
