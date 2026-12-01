import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { FilterChip } from "@/components/filter-chip";
import { Screen } from "@/components/screen";
import { Pronunciation, TagPill } from "@/components/tag-pill";
import { useTheme, useThemedStyles } from "@/components/theme-provider";
import { Palette } from "@/constants/theme";
import { parseBulkImport } from "@/data/bulk-import";
import { pickWordPlaceholder, WordPlaceholder } from "@/data/placeholders";
import { Card, Tag } from "@/data/types";
import { useLibrary } from "@/data/store";

type Field = "word" | "pronunciation" | "translation" | "tag";

export default function WordsScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { cards, tags, addCard, addCards, updateCard, deleteCard, addTag } = useLibrary();
  const [query, setQuery] = useState("");
  const [tagId, setTagId] = useState("all");
  const [sheet, setSheet] = useState<{ key: number; card: Card | null; tagIds: string[] } | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const sheetKey = useRef(0);
  const composeHandled = useRef(false);
  const params = useLocalSearchParams<{ compose?: string }>();
  const selected = tags.some((tag) => tag.id === tagId) ? tagId : "all";
  const tagsById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return cards.filter((card) => {
      if (selected !== "all" && !card.tagIds.includes(selected)) return false;
      if (!needle) return true;
      return card.word.toLowerCase().includes(needle) || card.translation.toLowerCase().includes(needle);
    });
  }, [cards, query, selected]);

  function openCreate() {
    sheetKey.current += 1;
    setSheet({
      key: sheetKey.current,
      card: null,
      tagIds: selected === "all" ? [] : [selected],
    });
  }

  useEffect(() => {
    if (params.compose !== "1") {
      composeHandled.current = false;
      return;
    }
    if (composeHandled.current) return;
    composeHandled.current = true;
    openCreate();
    router.setParams({ compose: undefined });
  }, [params.compose, selected]);

  return (
    <Screen contentStyle={styles.screen}>
      <View style={styles.top}>
        <View>
          <View style={styles.titleRow}>
            <Text style={styles.title}>Words</Text>
            <Pressable accessibilityRole="button" onPress={openCreate} hitSlop={8} style={styles.addWord}>
              <Ionicons name="add" size={22} color={colors.indigo} />
              <Text style={styles.addWordLabel}>Add</Text>
            </Pressable>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.total}>{cards.length} total</Text>
            <Text style={styles.metaDot}>·</Text>
            <Pressable accessibilityRole="button" onPress={() => setBulkOpen(true)} hitSlop={6}>
              <Text style={styles.bulkLink}>Paste words</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.placeholder} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search word or translation"
            placeholderTextColor={colors.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
            accessibilityLabel="Search word or translation"
          />
        </View>

        {tags.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.filters}
            contentContainerStyle={styles.filtersContent}
          >
            <FilterChip label="All" selected={selected === "all"} bordered onPress={() => setTagId("all")} />
            {tags.map((tag) => (
              <FilterChip key={tag.id} label={tag.name} selected={selected === tag.id} bordered onPress={() => setTagId(tag.id)} />
            ))}
          </ScrollView>
        ) : null}
      </View>

      <View style={styles.table}>
        <View style={styles.tableHead}>
          <Text style={[styles.columnLabel, styles.wordCol]}>Word</Text>
          <Text style={[styles.columnLabel, styles.translationCol]}>Translation</Text>
          <Text style={[styles.columnLabel, styles.tagCol]}>Tags</Text>
        </View>
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          style={styles.list}
          contentContainerStyle={filtered.length === 0 ? styles.emptyList : undefined}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => (
            <WordRow card={item} tagsById={tagsById} onLongPress={() => {
              sheetKey.current += 1;
              setSheet({ key: sheetKey.current, card: item, tagIds: item.tagIds });
            }} />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={
            <View style={styles.emptyBlock}>
              <Text style={styles.empty}>{cards.length === 0 ? "No words yet." : "No words match."}</Text>
              {cards.length === 0 ? (
                <Pressable accessibilityRole="button" onPress={openCreate} style={styles.emptyAction}>
                  <Text style={styles.emptyActionLabel}>Add a word</Text>
                </Pressable>
              ) : null}
            </View>
          }
        />
      </View>

      <WordSheet
        session={sheet}
        tags={tags}
        onClose={() => setSheet(null)}
        onSave={(input) => {
          if (!sheet) return;
          if (sheet.card) updateCard(sheet.card.id, input);
          else addCard(input);
          setSheet(null);
        }}
        onSaveAnother={(input) => addCard(input)}
        onDelete={() => {
          if (!sheet?.card) return;
          const id = sheet.card.id;
          const label = sheet.card.word;
          setSheet(null);
          Alert.alert("Delete word", `Remove “${label}” from your library?`, [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: () => deleteCard(id) },
          ]);
        }}
        onAddTag={addTag}
      />

      <BulkImportSheet
        visible={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onImport={(text) => {
          const parsed = parseBulkImport(text);
          if (parsed.rows.length === 0) {
            Alert.alert("Nothing to import", "Add one word and translation per line.");
            return;
          }
          const inputs = parsed.rows.map((row) => {
            const tagIds = row.tagNames
              .map((name) => addTag(name))
              .filter((id): id is string => Boolean(id));
            return {
              word: row.word,
              pronunciation: row.pronunciation,
              translation: row.translation,
              tagIds,
            };
          });
          const added = addCards(inputs);
          setBulkOpen(false);
          const skipNote = parsed.skipped > 0 ? ` Skipped ${parsed.skipped}.` : "";
          Alert.alert("Imported", `Added ${added} ${added === 1 ? "word" : "words"}.${skipNote}`);
        }}
      />
    </Screen>
  );
}

function WordRow({
  card,
  tagsById,
  onLongPress,
}: {
  card: Card;
  tagsById: Map<string, Tag>;
  onLongPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const rowTags = card.tagIds.map((id) => tagsById.get(id)).filter((tag): tag is Tag => Boolean(tag));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Long press to edit"
      onLongPress={onLongPress}
      delayLongPress={350}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={styles.wordCol}>
        <Text style={styles.word}>{card.word}</Text>
        <Pronunciation value={card.pronunciation} />
      </View>
      <Text style={[styles.translation, styles.translationCol]}>{card.translation}</Text>
      <View style={[styles.tagCol, styles.tagList]}>
        {rowTags.map((tag) => (
          <TagPill key={tag.id} name={tag.name} color={tag.color} size="sm" />
        ))}
      </View>
    </Pressable>
  );
}

type WordInput = { word: string; pronunciation: string; translation: string; tagIds: string[] };
type WordSession = { key: number; card: Card | null; tagIds: string[] };

function WordSheet({
  session,
  tags,
  onClose,
  onSave,
  onSaveAnother,
  onDelete,
  onAddTag,
}: {
  session: WordSession | null;
  tags: Tag[];
  onClose: () => void;
  onSave: (input: WordInput) => void;
  onSaveAnother: (input: WordInput) => void;
  onDelete: () => void;
  onAddTag: (name: string) => string | null;
}) {
  const closeRef = useRef(onClose);

  return (
    <Modal visible={session !== null} transparent animationType="fade" onRequestClose={() => closeRef.current()}>
      {session ? (
        <WordForm
          key={session.key}
          card={session.card}
          initialTagIds={session.tagIds}
          tags={tags}
          closeRef={closeRef}
          onClose={onClose}
          onSave={onSave}
          onSaveAnother={onSaveAnother}
          onDelete={onDelete}
          onAddTag={onAddTag}
        />
      ) : null}
    </Modal>
  );
}

function BulkImportSheet({
  visible,
  onClose,
  onImport,
}: {
  visible: boolean;
  onClose: () => void;
  onImport: (text: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!visible) setText("");
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding" keyboardVerticalOffset={Platform.OS === "android" ? 0 : 8}>
        <Pressable style={styles.backdropPress} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>Paste words</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
            style={styles.form}
            contentContainerStyle={styles.sheetContent}
          >
            <Text style={styles.bulkHint}>
              One per line, fields separated by \ :{"\n"}
              word \ translation{"\n"}
              word \ pronunciation \ translation{"\n"}
              word \ pronunciation \ translation \ tag1 \ tag2{"\n"}
              Skip pronunciation with an empty slot: word \\ translation \ tag1 \ tag2
            </Text>
            <TextInput
              value={text}
              onChangeText={setText}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={"bonjour \\ hello\nmerci \\ mer-see \\ thank you\nhola \\\\ hello \\ Greetings \\ Basics"}
              placeholderTextColor={colors.placeholder}
              multiline
              textAlignVertical="top"
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, styles.bulkInput, focused && styles.inputFocused]}
            />
          </ScrollView>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={text.trim().length === 0}
              onPress={() => onImport(text)}
              style={({ pressed }) => [
                styles.save,
                text.trim().length === 0 && styles.saveDisabled,
                pressed && text.trim().length > 0 && styles.pressed,
              ]}
            >
              <Text style={styles.saveLabel}>Import</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function WordForm({
  card,
  initialTagIds,
  tags,
  closeRef,
  onClose,
  onSave,
  onSaveAnother,
  onDelete,
  onAddTag,
}: {
  card: Card | null;
  initialTagIds: string[];
  tags: Tag[];
  closeRef: { current: () => void };
  onClose: () => void;
  onSave: (input: WordInput) => void;
  onSaveAnother: (input: WordInput) => void;
  onDelete: () => void;
  onAddTag: (name: string) => string | null;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const creating = card === null;
  const [placeholder, setPlaceholder] = useState<WordPlaceholder>(() => pickWordPlaceholder());
  const [word, setWord] = useState(card?.word ?? "");
  const [pronunciation, setPronunciation] = useState(card?.pronunciation ?? "");
  const [translation, setTranslation] = useState(card?.translation ?? "");
  const [tagIds, setTagIds] = useState(card?.tagIds ?? initialTagIds);
  const [focused, setFocused] = useState<Field | null>(null);
  const [creatingTag, setCreatingTag] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [pickingTags, setPickingTags] = useState(false);
  const selectedTags = tags.filter((tag) => tagIds.includes(tag.id));

  useEffect(() => {
    closeRef.current = () => {
      if (pickingTags) setPickingTags(false);
      else onClose();
    };
  }, [closeRef, onClose, pickingTags]);

  const canSave = word.trim().length > 0 && translation.trim().length > 0;
  const draft = { word, pronunciation, translation, tagIds };

  function clearEntry() {
    setWord("");
    setPronunciation("");
    setTranslation("");
    setFocused(null);
    setCreatingTag(false);
    setTagDraft("");
    setPickingTags(false);
    setPlaceholder((current) => pickWordPlaceholder(current));
  }

  function toggleTag(id: string) {
    setTagIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function commitTag() {
    const id = onAddTag(tagDraft);
    if (!id) return;
    setTagIds((current) => (current.includes(id) ? current : [...current, id]));
    setTagDraft("");
    setCreatingTag(false);
  }

  return (
    <KeyboardAvoidingView style={styles.backdrop} behavior="padding" keyboardVerticalOffset={Platform.OS === "android" ? 0 : 8}>
      <Pressable style={styles.backdropPress} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{creating ? "New word" : "Edit word"}</Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
          style={styles.form}
          contentContainerStyle={styles.sheetContent}
        >
          <Text style={styles.fieldLabel}>Word</Text>
          <TextInput
            value={word}
            onChangeText={setWord}
            onFocus={() => setFocused("word")}
            onBlur={() => setFocused(null)}
            placeholder={creating ? placeholder.word : undefined}
            placeholderTextColor={colors.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, focused === "word" && styles.inputFocused]}
          />

          <Text style={styles.fieldLabel}>Pronunciation</Text>
          <TextInput
            value={pronunciation}
            onChangeText={setPronunciation}
            onFocus={() => setFocused("pronunciation")}
            onBlur={() => setFocused(null)}
            placeholder={creating ? placeholder.pronunciation : undefined}
            placeholderTextColor={colors.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, focused === "pronunciation" && styles.inputFocused]}
          />

          <Text style={styles.fieldLabel}>Translation</Text>
          <TextInput
            value={translation}
            onChangeText={setTranslation}
            onFocus={() => setFocused("translation")}
            onBlur={() => setFocused(null)}
            placeholder={creating ? placeholder.translation : undefined}
            placeholderTextColor={colors.placeholder}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, focused === "translation" && styles.inputFocused]}
          />

          <Text style={styles.fieldLabel}>Tags</Text>
          <View style={styles.tags}>
            {selectedTags.map((tag) => (
              <Pressable
                key={tag.id}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${tag.name}`}
                onPress={() => toggleTag(tag.id)}
                style={[styles.tag, styles.tagSelected]}
              >
                <Text style={[styles.tagLabel, styles.tagLabelSelected]}>{tag.name}</Text>
                <Ionicons name="close" size={14} color={colors.onIndigo} />
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setCreatingTag(false);
                setPickingTags(true);
              }}
              style={styles.addTag}
            >
              <Text style={styles.newTagLabel}>Add tag</Text>
            </Pressable>
          </View>
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            disabled={!canSave}
            onPress={() => onSave(draft)}
            style={({ pressed }) => [styles.save, !canSave && styles.saveDisabled, pressed && canSave && styles.pressed]}
          >
            <Text style={styles.saveLabel}>{creating ? "Save word" : "Save changes"}</Text>
          </Pressable>
          {creating ? (
            <Pressable
              accessibilityRole="button"
              disabled={!canSave}
              onPress={() => {
                if (!canSave) return;
                onSaveAnother(draft);
                clearEntry();
              }}
              style={styles.another}
            >
              <Text style={[styles.anotherLabel, !canSave && styles.anotherDisabled]}>Save and add another</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" onPress={onDelete} style={styles.delete}>
              <Text style={styles.deleteLabel}>Delete word</Text>
            </Pressable>
          )}
        </View>
      </View>
      {pickingTags ? (
        <View style={styles.pickerLayer}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close tags" style={styles.pickerScrim} onPress={() => setPickingTags(false)} />
          <View style={styles.pickerSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Tags</Text>
              <Pressable accessibilityRole="button" onPress={() => setPickingTags(false)} hitSlop={8}>
                <Text style={styles.cancel}>Done</Text>
              </Pressable>
            </View>
            {tags.length === 0 ? (
              <Text style={styles.pickerEmpty}>No tags yet.</Text>
            ) : (
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.tagScroll}
                contentContainerStyle={styles.tagScrollContent}
              >
                {tags.map((tag) => {
                  const selected = tagIds.includes(tag.id);
                  return (
                    <Pressable
                      key={tag.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => toggleTag(tag.id)}
                      style={[styles.tag, selected ? styles.tagSelected : styles.tagIdle]}
                    >
                      {selected ? <Ionicons name="checkmark" size={14} color={colors.onIndigo} /> : null}
                      <Text style={[styles.tagLabel, selected && styles.tagLabelSelected]}>{tag.name}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
            {creatingTag ? (
              <View style={styles.newTagRow}>
                <TextInput
                  value={tagDraft}
                  onChangeText={setTagDraft}
                  onFocus={() => setFocused("tag")}
                  onBlur={() => setFocused(null)}
                  placeholder="Tag name"
                  placeholderTextColor={colors.placeholder}
                  autoCapitalize="words"
                  onSubmitEditing={commitTag}
                  style={[styles.input, styles.newTagInput, focused === "tag" && styles.inputFocused]}
                />
                <Pressable accessibilityRole="button" onPress={commitTag} style={styles.newTagAdd}>
                  <Text style={styles.newTagAddLabel}>Add</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setCreatingTag(true)} style={styles.newTag}>
                <Text style={styles.newTagLabel}>+ New tag</Text>
              </Pressable>
            )}
          </View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  screen: {
    paddingTop: 12,
    paddingHorizontal: 0,
    paddingBottom: 0,
  },
  top: {
    paddingHorizontal: 20,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  title: {
    color: colors.ink,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  addWord: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginBottom: 4,
  },
  addWordLabel: {
    color: colors.indigo,
    fontSize: 17,
    fontWeight: "700",
  },
  metaRow: {
    marginTop: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  total: {
    color: colors.muted,
    fontSize: 15,
  },
  metaDot: {
    color: colors.muted,
    fontSize: 15,
  },
  bulkLink: {
    color: colors.indigo,
    fontSize: 15,
    fontWeight: "600",
  },
  bulkHint: {
    marginBottom: 10,
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  bulkInput: {
    minHeight: 180,
  },
  search: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    borderRadius: 16,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    color: colors.ink,
    fontSize: 16,
    paddingVertical: 12,
  },
  filters: {
    marginTop: 14,
    marginHorizontal: -20,
  },
  filtersContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  table: {
    flex: 1,
    marginTop: 16,
    backgroundColor: colors.surface,
  },
  tableHead: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: colors.tableHead,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  columnLabel: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  list: {
    flex: 1,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  rowPressed: {
    backgroundColor: colors.tableHead,
  },
  wordCol: {
    flex: 1.15,
  },
  translationCol: {
    flex: 1,
  },
  tagCol: {
    flex: 0.9,
  },
  word: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: "700",
  },
  translation: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 20,
  },
  tagList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    justifyContent: "flex-start",
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    marginLeft: 14,
  },
  emptyBlock: {
    alignItems: "center",
    padding: 24,
    gap: 12,
  },
  empty: {
    textAlign: "center",
    color: colors.muted,
    fontSize: 15,
  },
  emptyAction: {
    backgroundColor: colors.indigoFill,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  emptyActionLabel: {
    color: colors.onIndigo,
    fontSize: 15,
    fontWeight: "700",
  },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: colors.backdrop,
  },
  backdropPress: {
    flex: 1,
  },
  sheet: {
    maxHeight: "88%",
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 8,
  },
  form: {
    flexShrink: 1,
  },
  sheetContent: {
    paddingBottom: 12,
    flexGrow: 1,
  },
  actions: {
    paddingTop: 4,
    paddingBottom: 12,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  sheetTitle: {
    color: colors.ink,
    fontSize: 24,
    fontWeight: "700",
  },
  cancel: {
    marginBottom: 4,
    color: colors.indigo,
    fontSize: 16,
    fontWeight: "600",
  },
  fieldLabel: {
    marginTop: 12,
    marginBottom: 8,
    color: colors.ink,
    fontSize: 15,
    fontWeight: "600",
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "transparent",
    color: colors.ink,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  inputFocused: {
    borderColor: colors.indigo,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  addTag: {
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.dashed,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tagScroll: {
    maxHeight: 280,
    flexGrow: 0,
  },
  tagScrollContent: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pickerLayer: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: "flex-end",
  },
  pickerScrim: {
    flex: 1,
    backgroundColor: colors.backdrop,
  },
  pickerSheet: {
    maxHeight: "80%",
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
    gap: 14,
  },
  pickerEmpty: {
    color: colors.muted,
    fontSize: 15,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tagIdle: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tagSelected: {
    backgroundColor: colors.indigoFill,
  },
  tagLabel: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: "600",
  },
  tagLabelSelected: {
    color: colors.onIndigo,
  },
  newTag: {
    alignSelf: "flex-start",
    marginTop: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.dashed,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  newTagLabel: {
    color: colors.muted,
    fontSize: 15,
    fontWeight: "600",
  },
  newTagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },
  newTagInput: {
    flex: 1,
  },
  newTagAdd: {
    backgroundColor: colors.indigoFill,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  newTagAddLabel: {
    color: colors.onIndigo,
    fontSize: 15,
    fontWeight: "700",
  },
  save: {
    backgroundColor: colors.indigoFill,
    borderRadius: 18,
    alignItems: "center",
    paddingVertical: 16,
  },
  saveDisabled: {
    opacity: 0.4,
  },
  pressed: {
    opacity: 0.85,
  },
  saveLabel: {
    color: colors.onIndigo,
    fontSize: 17,
    fontWeight: "700",
  },
  another: {
    alignItems: "center",
    paddingVertical: 12,
  },
  anotherLabel: {
    color: colors.indigo,
    fontSize: 16,
    fontWeight: "700",
  },
  anotherDisabled: {
    opacity: 0.4,
  },
  delete: {
    alignItems: "center",
    paddingVertical: 12,
  },
  deleteLabel: {
    color: colors.again,
    fontSize: 16,
    fontWeight: "700",
  },
});
