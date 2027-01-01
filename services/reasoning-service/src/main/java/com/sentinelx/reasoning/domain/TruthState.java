package com.sentinelx.reasoning.domain;

import java.util.Locale;

public enum TruthState {
    SATISFIED,
    UNSATISFIED,
    UNKNOWN;

    public static TruthState parse(String value) {
        if (value == null) {
            return UNKNOWN;
        }
        try {
            return valueOf(value.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            return UNKNOWN;
        }
    }

    public TruthState negate() {
        return switch (this) {
            case SATISFIED -> UNSATISFIED;
            case UNSATISFIED -> SATISFIED;
            case UNKNOWN -> UNKNOWN;
        };
    }

    public static TruthState and(TruthState left, TruthState right) {
        if (left == UNSATISFIED || right == UNSATISFIED) {
            return UNSATISFIED;
        }
        if (left == SATISFIED && right == SATISFIED) {
            return SATISFIED;
        }
        return UNKNOWN;
    }

    public static TruthState or(TruthState left, TruthState right) {
        if (left == SATISFIED || right == SATISFIED) {
            return SATISFIED;
        }
        if (left == UNSATISFIED && right == UNSATISFIED) {
            return UNSATISFIED;
        }
        return UNKNOWN;
    }
}
