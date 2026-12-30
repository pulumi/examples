package main

import (
	"reflect"
	"testing"
)

func TestParseOrigins(t *testing.T) {
	tests := map[string][]string{
		"":                          {},
		"https://cms.example.com":   {"https://cms.example.com"},
		" https://cms.example.com/": {"https://cms.example.com"},
		"https://a.example.com/, https://b.example.com,": {"https://a.example.com", "https://b.example.com"},
	}
	for list, want := range tests {
		if got := parseOrigins(list); !reflect.DeepEqual(got, want) {
			t.Errorf("parseOrigins(%q) = %q, want %q", list, got, want)
		}
	}
}

func TestToJS(t *testing.T) {
	// The text must not be able to close the script element.
	if got, want := toJS("</script>"), `"\u003c/script\u003e"`; got != want {
		t.Errorf("toJS = %s, want %s", got, want)
	}
	// The page calls origins.includes, so an empty list must not be null.
	if got, want := toJS(parseOrigins("")), "[]"; got != want {
		t.Errorf("toJS = %s, want %s", got, want)
	}
}
