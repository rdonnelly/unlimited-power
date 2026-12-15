import { A } from '@expo/html-elements';
import { memo, useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import RenderHtml, { type MixedStyleRecord } from 'react-native-render-html';

import type { Card } from '@data/Card';
import { useTheme } from '@hooks/useTheme';
import { colors } from '@styles/colors';

type CardDetailRulesClarificationsProps = {
  card: Card;
};

function CardDetailRulesClarifications({
  card,
}: CardDetailRulesClarificationsProps) {
  const { theme, themeStyles } = useTheme();
  const { width: windowWidth } = useWindowDimensions();

  const tagsStyles = useMemo(() => {
    return {
      body: {
        color: theme.text,
      },
      p: {
        marginTop: 0,
        marginHorizontal: 0,
        marginBottom: 16,
        padding: 0,
      },
    } satisfies MixedStyleRecord;
  }, [theme]);

  const rulesStyled = card.rulings.join('').trim();

  if (!rulesStyled) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.inner,
          {
            backgroundColor:
              theme.scheme === 'light' ? colors.orange100 : colors.amber950,
            borderColor:
              theme.scheme === 'light' ? colors.yellow500 : colors.amber800,
          },
        ]}
      >
        <Text style={[styles.heading, themeStyles.color]}>
          Rules Clarifications:
        </Text>
        <RenderHtml
          contentWidth={windowWidth - 32}
          source={{ html: rulesStyled }}
          tagsStyles={tagsStyles}
        />
        <View style={styles.credit}>
          <A
            href={`https://starwarsunlimited.com${card.url}`}
            style={[styles.creditText, themeStyles.colorSubdued]}
          >
            Source: starwarsunlimited.com
          </A>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 16,
    width: '100%',
  },
  inner: {
    alignItems: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 4,
    justifyContent: 'center',
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  heading: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
  },
  credit: {
    alignSelf: 'flex-end',
    marginBottom: 16,
  },
  creditText: {
    fontStyle: 'italic',
  },
});

const memoCardDetailRulesClarifications =
  memo<CardDetailRulesClarificationsProps>(CardDetailRulesClarifications);
export { memoCardDetailRulesClarifications as CardDetailRulesClarifications };
